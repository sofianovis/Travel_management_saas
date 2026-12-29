/** Quick tasks of the dashboard (roadmap step 15): each user has their own. */
import { Api, Session, startApi } from './support/api.js';

let api: Api;
let admin: Session;

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('tasks');
});
afterAll(() => api?.stop());

const texts = async (token: string) => (await api.get('/tasks', token)).json.map((t: { text: string }) => t.text);

describe('quick tasks', () => {
  it('starts empty; adds, ticks and deletes, with unfinished tasks first', async () => {
    expect((await api.get('/tasks', admin.token)).json).toEqual([]);
    const first = (await api.post('/tasks', admin.token, { text: '  الاتصال بالقنصلية ' })).json;
    expect(first).toMatchObject({ text: 'الاتصال بالقنصلية', done: false });
    await api.post('/tasks', admin.token, { text: 'تأكيد الفندق' });
    expect(await texts(admin.token)).toEqual(['تأكيد الفندق', 'الاتصال بالقنصلية']);

    const [newest] = (await api.get('/tasks', admin.token)).json;
    expect((await api.patch(`/tasks/${newest.id}`, admin.token, { done: true })).status).toBe(200);
    expect(await texts(admin.token)).toEqual(['الاتصال بالقنصلية', 'تأكيد الفندق']);

    expect((await api.del(`/tasks/${newest.id}`, admin.token)).status).toBe(200);
    expect(await texts(admin.token)).toEqual(['الاتصال بالقنصلية']);
  });

  it('a colleague neither sees nor changes them', async () => {
    const [task] = (await api.get('/tasks', admin.token)).json;
    const colleague = await api.addStaff(admin, 'employee', admin.user.branchId!);
    expect(await texts(colleague.token)).toEqual([]);
    expect((await api.patch(`/tasks/${task.id}`, colleague.token, { done: true })).status).toBe(404);
    expect((await api.del(`/tasks/${task.id}`, colleague.token)).status).toBe(404);
    expect((await api.get('/tasks', admin.token)).json[0]).toMatchObject({ id: task.id, done: false });
  });

  it('refuses an empty or very long task, and anyone not signed in', async () => {
    for (const body of [{}, { text: '   ' }, { text: 'x'.repeat(201) }]) {
      expect((await api.post('/tasks', admin.token, body)).status, JSON.stringify(body).slice(0, 30)).toBe(400);
    }
    expect((await api.get('/tasks')).status).toBe(401);
  });

  it('holds at most 100 tasks per user', async () => {
    await api.db.query(
      `INSERT INTO "UserTask" (id, "userId", text) SELECT gen_random_uuid()::text, $1, 'مهمة ' || n FROM generate_series(1, 99) n`,
      [admin.user.id],
    );
    expect((await api.post('/tasks', admin.token, { text: 'واحدة زائدة' })).status).toBe(409);
  });
});
