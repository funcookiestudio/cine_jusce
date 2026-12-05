// Esquema do banco D1 (criado na primeira chamada) e migrações de colunas.

// Tabelas criadas na primeira chamada (CREATE IF NOT EXISTS), sem passo manual.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS lists (
     code TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS members (
     id TEXT PRIMARY KEY,
     list_code TEXT NOT NULL REFERENCES lists(code),
     name TEXT NOT NULL,
     token_hash TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_members_list ON members(list_code)`,
  `CREATE TABLE IF NOT EXISTS movies (
     list_code TEXT NOT NULL REFERENCES lists(code),
     tmdb_id INTEGER NOT NULL,
     title TEXT NOT NULL,
     original_title TEXT,
     year TEXT,
     poster TEXT,
     backdrop TEXT,
     overview TEXT,
     runtime INTEGER,
     genres TEXT,
     director TEXT,
     cast TEXT,
     trailer TEXT,
     added_by TEXT NOT NULL,
     added_at INTEGER NOT NULL,
     watched INTEGER NOT NULL DEFAULT 0,
     watched_at INTEGER,
     PRIMARY KEY (list_code, tmdb_id)
   )`,
  // "Quero ver": um voto por pessoa por filme
  `CREATE TABLE IF NOT EXISTS votes (
     list_code TEXT NOT NULL,
     tmdb_id INTEGER NOT NULL,
     member_id TEXT NOT NULL,
     PRIMARY KEY (list_code, tmdb_id, member_id)
   )`,
  // Salas abertas agora; o anfitrião renova updated_at a cada ~25 s
  `CREATE TABLE IF NOT EXISTS rooms (
     room_code TEXT PRIMARY KEY,
     list_code TEXT NOT NULL,
     tmdb_id INTEGER NOT NULL,
     host_id TEXT NOT NULL,
     people INTEGER NOT NULL DEFAULT 1,
     updated_at INTEGER NOT NULL,
     name TEXT,
     kind TEXT,
     title TEXT,
     cover TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS idx_rooms_list ON rooms(list_code)`,
  // Avisos: um aparelho (endpoint) pode estar inscrito em várias listas
  `CREATE TABLE IF NOT EXISTS push_subs (
     endpoint TEXT NOT NULL,
     list_code TEXT NOT NULL,
     member_id TEXT NOT NULL,
     p256dh TEXT NOT NULL,
     auth TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (endpoint, list_code)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_push_list ON push_subs(list_code)`,
  // Chaves VAPID do Worker (uma linha só)
  `CREATE TABLE IF NOT EXISTS push_keys (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     public_key TEXT NOT NULL,
     private_jwk TEXT NOT NULL
   )`,
  // Convites de uso único (guardamos só o hash do convite)
  `CREATE TABLE IF NOT EXISTS invites (
     token_hash TEXT PRIMARY KEY,
     list_code TEXT NOT NULL,
     created_by TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL,
     used_by TEXT,
     used_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS idx_invites_list ON invites(list_code)`,
  // Bloqueados: valem para o aparelho (hash do identificador do aparelho), sem guardar quem é a pessoa
  `CREATE TABLE IF NOT EXISTS bans (
     list_code TEXT NOT NULL,
     device TEXT NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (list_code, device)
   )`,
  // Contagem de usos por janela de tempo (limite de uso); a chave é um hash, nunca o IP puro
  `CREATE TABLE IF NOT EXISTS hits (
     k TEXT NOT NULL,
     w INTEGER NOT NULL,
     n INTEGER NOT NULL,
     PRIMARY KEY (k, w)
   )`,
];
let schemaReady = null;
export function ensureSchema(db) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.batch(SCHEMA.map(s => db.prepare(s)));
      // Bancos criados antes do nome da sala não têm a coluna "name"
      const cols = await db.prepare('PRAGMA table_info(rooms)').all();
      if (!cols.results.some(c => c.name === 'name')) await db.prepare('ALTER TABLE rooms ADD COLUMN name TEXT').run();
      // Salas de vídeo (YouTube) e jogo: tipo, título e capa guardados na própria sala
      for (const col of ['kind', 'title', 'cover']) if (!cols.results.some(c => c.name === col)) await db.prepare('ALTER TABLE rooms ADD COLUMN ' + col + ' TEXT').run();
      // Dono da lista e "só com convite". Listas antigas continuam abertas (require_invite = 0) até o dono ligar.
      const lcols = await db.prepare('PRAGMA table_info(lists)').all();
      if (!lcols.results.some(c => c.name === 'owner_id')) await db.prepare('ALTER TABLE lists ADD COLUMN owner_id TEXT').run();
      if (!lcols.results.some(c => c.name === 'require_invite')) await db.prepare('ALTER TABLE lists ADD COLUMN require_invite INTEGER NOT NULL DEFAULT 0').run();
      const mcols = await db.prepare('PRAGMA table_info(members)').all();
      if (!mcols.results.some(c => c.name === 'device')) await db.prepare('ALTER TABLE members ADD COLUMN device TEXT').run();
    })().catch(e => { schemaReady = null; throw e; });
  }
  return schemaReady;
}
