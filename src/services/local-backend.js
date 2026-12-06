// Backend local (sin internet): guarda usuarios y productos en localStorage.
// Se usa automáticamente si no hay configuración de Firebase en .env.
// Las contraseñas nunca se guardan en texto plano: se derivan con PBKDF2 + sal.
const USERS_KEY = 'mistock_users';
const SESSION_KEY = 'mistock_session';
const productsKey = (uid) => `mistock_products_${uid}`;

const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    if (e?.name === 'QuotaExceededError') throw new Error('No hay espacio en el modo local. Usa menos fotos o configura Firebase.');
    throw e;
  }
};

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array(hex.match(/.{2}/g).map((h) => parseInt(h, 16)));

async function hashPassword(password, saltHex) {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, key, 256);
  return { salt: toHex(salt), hash: toHex(bits) };
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const publicUser = (u) => (u ? { uid: u.uid, email: u.email, name: u.name } : null);
const withIds = (galeria) => galeria.map((p) => ({ id: p.id || newId(), data: p.data }));
const summary = ({ galeria, ...rest }) => ({
  ...rest,
  fotos: galeria?.length || 0,
  miniatura: rest.miniatura || rest.portada || galeria?.[0]?.data || ''
});

export function createLocalBackend() {
  const listeners = new Set();
  const current = () => {
    const uid = read(SESSION_KEY, null);
    return publicUser(Object.values(read(USERS_KEY, {})).find((u) => u.uid === uid));
  };
  const emit = () => listeners.forEach((cb) => cb(current()));

  return {
    mode: 'local',

    onAuthChange(cb) {
      listeners.add(cb);
      queueMicrotask(() => cb(current()));
      return () => listeners.delete(cb);
    },

    async register({ name, email, password }) {
      email = email.trim().toLowerCase();
      if (password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
      const users = read(USERS_KEY, {});
      if (users[email]) throw new Error('Ese correo ya está registrado.');
      const { salt, hash } = await hashPassword(password);
      users[email] = { uid: newId(), name, email, salt, hash };
      write(USERS_KEY, users);
      write(SESSION_KEY, users[email].uid);
      emit();
      return publicUser(users[email]);
    },

    async login({ email, password }) {
      email = email.trim().toLowerCase();
      const user = read(USERS_KEY, {})[email];
      if (!user) throw new Error('Correo o contraseña incorrectos.');
      const { hash } = await hashPassword(password, user.salt);
      if (hash !== user.hash) throw new Error('Correo o contraseña incorrectos.');
      write(SESSION_KEY, user.uid);
      emit();
      return publicUser(user);
    },

    async logout() {
      localStorage.removeItem(SESSION_KEY);
      emit();
    },

    async listProducts(uid) {
      return read(productsKey(uid), []).map(summary).sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async getProduct(uid, id) {
      return read(productsKey(uid), []).find((p) => p.id === id) || null;
    },

    async createProduct(uid, data, galeria = []) {
      const list = read(productsKey(uid), []);
      const now = Date.now();
      const p = { ...data, id: newId(), galeria: withIds(galeria), createdAt: now, updatedAt: now };
      list.push(p);
      write(productsKey(uid), list);
      return p.id;
    },

    async updateProduct(uid, id, data, galeria = []) {
      const list = read(productsKey(uid), []);
      const i = list.findIndex((p) => p.id === id);
      if (i === -1) throw new Error('El producto no existe.');
      list[i] = { ...list[i], ...data, galeria: withIds(galeria), updatedAt: Date.now() };
      write(productsKey(uid), list);
    },

    async deleteProduct(uid, id) {
      write(productsKey(uid), read(productsKey(uid), []).filter((p) => p.id !== id));
    }
  };
}