// Constantes e limites do backend (valores fixos, sem lógica).

// Sites que podem pedir credenciais (o próprio Worker e a cópia no GitHub Pages).
export const ALLOWED_ORIGINS = [
  'https://cine-jusce.funcookiestudio.workers.dev',
  'https://funcookiestudio.github.io',
];
// Só para desenvolver no computador (wrangler dev); vale apenas para /api.
export const DEV_ORIGINS = ['http://localhost:8787', 'http://127.0.0.1:8787'];

export const TMDB_DEFAULT = 'https://api.themoviedb.org/3';
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 letras/números, sem O/0/I/1
export const HEX = '0123456789abcdef';
export const MAX_MOVIES = 300;   // por lista
export const MAX_MEMBERS = 30;   // por lista
export const MAX_ROOMS_PER_HOST = 3;   // salas abertas ao mesmo tempo por anfitrião
export const INVITE_TTL = 24 * 3600e3; // convite de uso único vale 24 h
export const ROOM_TTL = 60000;   // sala some da lista se o anfitrião ficar 60 s sem avisar
