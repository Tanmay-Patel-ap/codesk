import { LANGS } from '../../shared/langs.js';

const MAX_CODE_LEN = 100_000;
const MAX_STDIN_LEN = 50_000;
const REQUEST_TIMEOUT_MS = 10_000;
const WANDBOX_URL = 'https://wandbox.org/api/compile.json';
const CODAPI_URL = 'https://api.codapi.org/v1/exec';

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Encapsulates remote code execution behind a uniform execute({ ext, code, stdin }) API.
 * Uses Codapi + Wandbox by default (zero config), or Judge0 when JUDGE0_URL / RUNNER_PROVIDER=judge0 is set.
 */
export class CodeRunner {
  constructor(options = {}) {
    this.options = options;
  }

  getJudge0Config() {
    const rawUrl = this.options.judge0Url ?? process.env.JUDGE0_URL ?? '';
    const rawHeaders = this.options.judge0Headers ?? process.env.JUDGE0_HEADERS ?? '{}';
    let parsedHeaders;
    try {
      parsedHeaders = JSON.parse(rawHeaders);
    } catch {
      throw createHttpError(500, 'Invalid JUDGE0_HEADERS JSON in server/.env');
    }
    return {
      url: rawUrl.replace(/\/+$/, ''),
      headers: { 'Content-Type': 'application/json', ...parsedHeaders },
    };
  }

  resolveProvider(ext, stdin) {
    const explicit = (this.options.provider ?? process.env.RUNNER_PROVIDER ?? '').toLowerCase();
    if (explicit === 'judge0' || explicit === 'wandbox' || explicit === 'codapi') {
      return explicit;
    }
    if (this.options.judge0Url ?? process.env.JUDGE0_URL) {
      return 'judge0';
    }
    // Codapi is fast & reliable for C/C++/Python/Java when stdin isn't required; Wandbox handles JS and stdin
    if (!stdin && LANGS[ext]?.codapi) {
      return 'codapi';
    }
    return 'wandbox';
  }

  async postJson(url, headers, payload, providerName) {
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      const detail = err.cause?.code || err.cause?.message || err.message;
      console.error(`[CodeRunner:${providerName}]`, detail);
      const msg =
        err.name === 'TimeoutError'
          ? 'Execution timed out'
          : `Failed to reach ${providerName} (${detail})`;
      throw createHttpError(504, msg);
    }

    if (!response.ok) {
      throw createHttpError(502, `${providerName} returned HTTP ${response.status}`);
    }
    return response.json();
  }

  async runCodapi(ext, code) {
    const sandbox = LANGS[ext]?.codapi;
    if (!sandbox) throw createHttpError(400, 'Language not supported on Codapi');

    const data = await this.postJson(
      this.options.codapiUrl ?? CODAPI_URL,
      { 'Content-Type': 'application/json' },
      { sandbox, command: 'run', files: { '': code } },
      'Codapi'
    );

    return {
      stdout: data.stdout || '',
      stderr: data.stderr || '',
      time: typeof data.duration === 'number' ? (data.duration / 1000).toFixed(2) : null,
      status: data.ok ? 'Accepted' : 'Error',
    };
  }

  async runWandbox(ext, code, stdin) {
    const compiler = LANGS[ext]?.wandbox;
    if (!compiler) throw createHttpError(400, 'Language not supported');

    // Wandbox compiles Java inside prog.java, where a public class named Main fails javac
    const source = ext === 'java' ? code.replace(/\bpublic\s+class\s+Main\b/, 'class Main') : code;
    const url = this.options.wandboxUrl ?? WANDBOX_URL;
    const headers = { 'Content-Type': 'application/json' };
    const payload = { compiler, code: source, stdin };

    const hasCrunError = (d) =>
      d.status === '126' && `${d.compiler_error || ''}\n${d.program_error || ''}`.includes('crun:');

    let data = await this.postJson(url, headers, payload, 'Wandbox');
    // Retry once after brief pause if Wandbox's container runtime hits a transient load error (exit 126)
    if (hasCrunError(data)) {
      await new Promise((r) => setTimeout(r, 400));
      data = await this.postJson(url, headers, payload, 'Wandbox');
    }

    if (hasCrunError(data)) {
      throw createHttpError(503, 'Wandbox sandbox is temporarily overloaded. Please click Run again.');
    }

    const stderr = [data.compiler_error, data.program_error].filter(Boolean).join('\n');
    let status = 'Accepted';
    if (data.status !== '0') {
      if (data.signal) status = `Terminated (${data.signal})`;
      else if (data.compiler_error) status = 'Compilation Error';
      else status = `Exited (${data.status || '1'})`;
    }

    return {
      stdout: data.program_output || '',
      stderr,
      time: null,
      status,
    };
  }

  async runJudge0(ext, code, stdin) {
    const language_id = LANGS[ext]?.judge0;
    if (!language_id) throw createHttpError(400, 'Language not supported');

    const { url, headers } = this.getJudge0Config();
    if (!url) {
      throw createHttpError(503, 'Judge0 API is not configured. Set JUDGE0_URL in server/.env.');
    }

    const data = await this.postJson(
      `${url}/submissions?base64_encoded=false&wait=true`,
      headers,
      { language_id, source_code: code, stdin },
      'Judge0'
    );

    return {
      stdout: data.stdout || '',
      stderr: data.stderr || data.compile_output || '',
      time: data.time ?? null,
      status: data.status?.description || 'Completed',
    };
  }

  async execute({ ext, code, stdin = '' }) {
    if (!LANGS[ext]?.judge0 && !LANGS[ext]?.wandbox && !LANGS[ext]?.codapi) {
      throw createHttpError(400, 'Language not supported');
    }
    if (typeof code !== 'string' || code.length > MAX_CODE_LEN) {
      throw createHttpError(400, `Code must be a string under ${MAX_CODE_LEN} characters`);
    }
    if (typeof stdin !== 'string' || stdin.length > MAX_STDIN_LEN) {
      throw createHttpError(400, `Stdin must be a string under ${MAX_STDIN_LEN} characters`);
    }

    const provider = this.resolveProvider(ext, stdin);
    if (provider === 'judge0') return this.runJudge0(ext, code, stdin);
    if (provider === 'codapi') return this.runCodapi(ext, code);
    return this.runWandbox(ext, code, stdin);
  }
}
