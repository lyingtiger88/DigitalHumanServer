import {mkdir, readFile, rename, writeFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

export class JobStore {
  constructor(root) {
    this.root = root;
    this.jobsDir = join(root, 'jobs');
  }

  async init() {
    await mkdir(this.jobsDir, {recursive: true});
  }

  async create(spec, baseCharacter = null) {
    const now = new Date().toISOString();
    const job = {
      id: randomUUID(),
      type: 'character.generate',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      spec,
      baseCharacter,
      createdAt: now,
      updatedAt: now,
      result: null,
      error: null
    };
    await this.write(job);
    return job;
  }

  async write(job) {
    await mkdir(this.jobsDir, {recursive: true});
    const target = join(this.jobsDir, `${job.id}.json`);
    const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, JSON.stringify(job, null, 2), {mode: 0o600});
    await rename(temp, target);
  }

  async get(id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    try {
      return JSON.parse(await readFile(join(this.jobsDir, `${id}.json`), 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  async list(limit = 50) {
    const names = (await readdir(this.jobsDir)).filter(name => /^[0-9a-f-]{36}\.json$/i.test(name));
    const jobs = await Promise.all(names.map(name => readFile(join(this.jobsDir, name), 'utf8').then(JSON.parse)));
    return jobs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }
}
