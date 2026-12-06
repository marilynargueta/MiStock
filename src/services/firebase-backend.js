import { initializeApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';

const ERRORES = {
  'auth/email-already-in-use': 'Ese correo ya está registrado.',
  'auth/invalid-email': 'El correo no es válido.',
  'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'Correo o contraseña incorrectos.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento.',
  'auth/network-request-failed': 'Sin conexión a internet.',
  'permission-denied': 'No tienes permiso para esta acción. Revisa las reglas de Firestore.',
  'invalid-argument': 'Las imágenes son demasiado pesadas. Usa fotos más pequeñas.'
};

const traducir = (err) => new Error(ERRORES[err?.code] || err?.message || 'Ocurrió un error.');
const toUser = (u) => (u ? { uid: u.uid, email: u.email, name: u.displayName || u.email } : null);

export function createFirebaseBackend(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  const productsCol = (uid) => collection(db, 'users', uid, 'products');
  const productRef = (uid, id) => doc(db, 'users', uid, 'products', id);
  const photosCol = (uid, id) => collection(db, 'users', uid, 'products', id, 'photos');

  const wrap = (fn) => async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      throw traducir(e);
    }
  };

  // Sincroniza la galería: borra las fotos quitadas y agrega las nuevas.
  async function syncGallery(batch, uid, id, galeria) {
    const existing = await getDocs(photosCol(uid, id));
    const keep = new Set(galeria.filter((p) => p.id).map((p) => p.id));
    existing.docs.forEach((d) => {
      if (!keep.has(d.id)) batch.delete(d.ref);
    });
    galeria.forEach((p, order) => {
      const ref = p.id ? doc(photosCol(uid, id), p.id) : doc(photosCol(uid, id));
      batch.set(ref, { data: p.data, order });
    });
  }

  return {
    mode: 'firebase',

    onAuthChange(cb) {
      return onAuthStateChanged(auth, (u) => cb(toUser(u)));
    },

    register: wrap(async ({ name, email, password }) => {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      return toUser({ ...cred.user, uid: cred.user.uid, email: cred.user.email, displayName: name });
    }),

    login: wrap(async ({ email, password }) => toUser((await signInWithEmailAndPassword(auth, email, password)).user)),

    logout: wrap(() => signOut(auth)),

    listProducts: wrap(async (uid) => {
      const snap = await getDocs(query(productsCol(uid), orderBy('updatedAt', 'desc')));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }),

    getProduct: wrap(async (uid, id) => {
      const snap = await getDoc(productRef(uid, id));
      if (!snap.exists()) return null;
      const photos = await getDocs(query(photosCol(uid, id), orderBy('order')));
      return { id: snap.id, ...snap.data(), galeria: photos.docs.map((p) => ({ id: p.id, data: p.data().data })) };
    }),

    createProduct: wrap(async (uid, data, galeria = []) => {
      const ref = doc(productsCol(uid));
      const batch = writeBatch(db);
      batch.set(ref, { ...data, fotos: galeria.length, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      galeria.forEach((p, order) => batch.set(doc(photosCol(uid, ref.id)), { data: p.data, order }));
      await batch.commit();
      return ref.id;
    }),

    updateProduct: wrap(async (uid, id, data, galeria = []) => {
      const batch = writeBatch(db);
      batch.update(productRef(uid, id), { ...data, fotos: galeria.length, updatedAt: serverTimestamp() });
      await syncGallery(batch, uid, id, galeria);
      await batch.commit();
    }),

    deleteProduct: wrap(async (uid, id) => {
      const batch = writeBatch(db);
      (await getDocs(photosCol(uid, id))).docs.forEach((d) => batch.delete(d.ref));
      batch.delete(productRef(uid, id));
      await batch.commit();
    })
  };
}
