import './styles.css';
import { getBackend } from './services/backend.js';
import { esc, fmtMoney, fmtDate, compressImage, youtubeId } from './utils.js';


const CATEGORIAS = ['Ropa', 'Calzado', 'Accesorios', 'Alimentos', 'Bebidas', 'Belleza y cuidado', 'Hogar', 'Tecnología', 'Papelería', 'Artesanías', 'Juguetes', 'Otro'];
const UNIDADES = ['Unidad', 'Par', 'Paquete', 'Caja', 'Docena', 'Libra', 'Kilogramo', 'Litro', 'Metro'];
const ESTADOS = ['Disponible', 'Por reabastecer', 'Agotado', 'Descontinuado'];
const MAX_FOTOS = 4;

const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
const isDesktop = !!window.mistock?.isElectron;

let backend;
let user = null;

function toast(msg, type = 'ok') {
  $toast.textContent = msg;
  $toast.className = `show ${type}`;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($toast.className = ''), 2600);
}

const go = (hash) => (location.hash === hash ? render() : (location.hash = hash));
const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
const opts = (list, val) => list.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('');

function stockInfo(p) {
  const stock = Number(p.stock) || 0;
  if (stock <= 0) return { cls: 'out', text: 'Sin stock' };
  if (p.stockMinimo != null && stock <= Number(p.stockMinimo)) return { cls: 'low', text: 'Stock bajo' };
  return { cls: 'okk', text: 'En stock' };
}

function layout(content) {
  return `
    <header class="topbar">
      <a class="brand" href="#/productos"><span class="logo">▣</span> MiStock</a>
      <div class="topbar-right">
        <span class="badge" title="Plataforma">${isDesktop ? '🖥️ Escritorio' : '🌐 Web'}</span>
        ${backend.mode === 'local' ? '<span class="badge warn" title="Sin Firebase: los datos se guardan solo en este dispositivo">Modo local</span>' : ''}
        <span class="user">👤 ${esc(user.name)}</span>
        <button class="btn ghost" id="logout">Cerrar sesión</button>
      </div>
    </header>
    <main class="container">${content}</main>`;
}

function paint(content) {
  $app.innerHTML = layout(content);
  document.getElementById('logout')?.addEventListener('click', async () => {
    await backend.logout();
    toast('Sesión cerrada');
  });
}

function authView(kind) {
  const isLogin = kind === 'login';
  $app.innerHTML = `
    <div class="auth-wrap">
      <section class="auth-hero">
        <h1><span class="logo">▣</span> MiStock</h1>
        <p>El inventario de tu emprendimiento, en la web y en tu escritorio.</p>
        <ul>
          <li>📦 Registra productos con fotos</li>
          <li>📊 Controla stock, precios y estados</li>
          <li>🔒 Cada usuario ve solo su inventario</li>
        </ul>
      </section>
      <form class="card auth" id="authForm" novalidate>
        <h2>${isLogin ? 'Iniciar sesión' : 'Crear cuenta'}</h2>
        ${isLogin ? '' : `
        <label>Nombre o nombre del negocio
          <input name="name" required autocomplete="name" placeholder="Tienda Demo" />
        </label>`}
        <label>Correo electrónico
          <input name="email" type="email" required autocomplete="email" placeholder="demo@ejemplo.com" />
        </label>
        <label>Contraseña
          <input name="password" type="password" required minlength="6" autocomplete="${isLogin ? 'current-password' : 'new-password'}" placeholder="Mínimo 6 caracteres" />
        </label>
        ${isLogin ? '' : `
        <label>Confirmar contraseña
          <input name="confirm" type="password" required minlength="6" autocomplete="new-password" />
        </label>`}
        <p class="error" id="authError" hidden></p>
        <button class="btn primary block" type="submit">${isLogin ? 'Entrar' : 'Registrarme'}</button>
        <p class="switch">
          ${isLogin ? '¿No tienes cuenta? <a href="#/registro">Regístrate</a>' : '¿Ya tienes cuenta? <a href="#/login">Inicia sesión</a>'}
        </p>
      </form>
    </div>`;

  const form = document.getElementById('authForm');
  const $err = document.getElementById('authError');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const fail = (m) => { $err.textContent = m; $err.hidden = false; };
    if (!isLogin && !data.name.trim()) return fail('Escribe tu nombre.');
    if (!/^\S+@\S+\.\S+$/.test(data.email)) return fail('Escribe un correo válido.');
    if (data.password.length < 6) return fail('La contraseña debe tener al menos 6 caracteres.');
    if (!isLogin && data.password !== data.confirm) return fail('Las contraseñas no coinciden.');

    const btn = form.querySelector('button[type=submit]');
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Un momento…';
    try {
      if (isLogin) {
        await backend.login(data);
        toast('¡Bienvenido de nuevo!');
      } else {
        user = await backend.register({ ...data, name: data.name.trim() });
        toast('¡Cuenta creada!');
        render();
      }
    } catch (err) {
      fail(err.message);
      btn.disabled = false;
      btn.textContent = label;
    }
  });
}

async function listView() {
  paint('<p class="loading">Cargando tu inventario…</p>');
  let products = [];
  try {
    products = await backend.listProducts(user.uid);
  } catch (e) {
    toast(e.message, 'error');
  }

  const unidades = products.reduce((s, p) => s + (Number(p.stock) || 0), 0);
  const valor = products.reduce((s, p) => s + (Number(p.precio) || 0) * (Number(p.stock) || 0), 0);
  const bajos = products.filter((p) => stockInfo(p).cls !== 'okk').length;

  paint(`
    <section class="head">
      <div>
        <h1>Mi inventario</h1>
        <p class="muted">Productos de tu emprendimiento</p>
      </div>
      <a class="btn primary" href="#/productos/nuevo" id="newProduct">＋ Nuevo producto</a>
    </section>
    <section class="stats">
      <div class="stat"><span>Productos</span><strong>${products.length}</strong></div>
      <div class="stat"><span>Unidades en stock</span><strong>${unidades}</strong></div>
      <div class="stat"><span>Valor del inventario</span><strong>${fmtMoney(valor)}</strong></div>
      <div class="stat ${bajos ? 'alert' : ''}"><span>Stock bajo o agotado</span><strong>${bajos}</strong></div>
    </section>
    <section class="filters">
      <input type="search" id="q" placeholder="Buscar por nombre, código o proveedor…" />
      <select id="fCat"><option value="">Todas las categorías</option>${opts(CATEGORIAS)}</select>
      <select id="fEstado"><option value="">Todos los estados</option>${opts(ESTADOS)}</select>
    </section>
    <section class="grid" id="grid"></section>
  `);

  const $grid = document.getElementById('grid');
  const $q = document.getElementById('q');
  const $cat = document.getElementById('fCat');
  const $est = document.getElementById('fEstado');

  const draw = () => {
    const q = $q.value.trim().toLowerCase();
    const list = products.filter(
      (p) =>
        (!$cat.value || p.categoria === $cat.value) &&
        (!$est.value || p.estado === $est.value) &&
        (!q || `${p.nombre} ${p.codigo} ${p.proveedor}`.toLowerCase().includes(q))
    );
    if (!products.length) {
      $grid.innerHTML = `<div class="empty card"><p>📦 Aún no tienes productos registrados.</p><a class="btn primary" href="#/productos/nuevo">Agregar mi primer producto</a></div>`;
      return;
    }
    if (!list.length) {
      $grid.innerHTML = `<div class="empty card"><p>No hay productos que coincidan con la búsqueda.</p></div>`;
      return;
    }
    $grid.innerHTML = list
      .map((p) => {
        const s = stockInfo(p);
        return `
        <article class="card product" data-id="${esc(p.id)}">
          <a class="cover" href="#/productos/${encodeURIComponent(p.id)}">
            ${p.miniatura || p.portada ? `<img src="${esc(p.miniatura || p.portada)}" alt="${esc(p.nombre)}" loading="lazy" />` : '<span class="ph">📦</span>'}
            <span class="pill e-${slug(p.estado)}">${esc(p.estado)}</span>
          </a>
          <div class="body">
            <p class="cat">${esc(p.categoria)}${p.codigo ? ` · ${esc(p.codigo)}` : ''}</p>
            <h3><a href="#/productos/${encodeURIComponent(p.id)}">${esc(p.nombre)}</a></h3>
            <p class="price">${fmtMoney(p.precio)} <small>/ ${esc((p.unidad || 'Unidad').toLowerCase())}</small></p>
            <p class="stock ${s.cls}">${esc(p.stock)} en stock · ${s.text}</p>
            <div class="actions">
              <a class="btn small" href="#/productos/${encodeURIComponent(p.id)}/editar">✏️ Editar</a>
              <button class="btn small danger" data-del="${esc(p.id)}">🗑️ Eliminar</button>
            </div>
          </div>
        </article>`;
      })
      .join('');
  };

  [$q, $cat, $est].forEach((el) => el.addEventListener('input', draw));
  $grid.addEventListener('click', async (e) => {
    const id = e.target.closest('[data-del]')?.dataset.del;
    if (!id) return;
    const p = products.find((x) => x.id === id);
    if (!confirm(`¿Eliminar "${p?.nombre}" del inventario?`)) return;
    try {
      await backend.deleteProduct(user.uid, id);
      products = products.filter((x) => x.id !== id);
      draw();
      toast('Producto eliminado');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  draw();
}

async function detailView(id) {
  paint('<p class="loading">Cargando…</p>');
  let p;
  try {
    p = await backend.getProduct(user.uid, id);
  } catch (e) {
    toast(e.message, 'error');
  }
  if (!p) {
    toast('Ese producto no existe', 'error');
    return go('#/productos');
  }
  const s = stockInfo(p);
  const vid = youtubeId(p.video);
  const margen = p.costo ? Number(p.precio) - Number(p.costo) : null;
  const fotos = [p.portada, ...(p.galeria || []).map((g) => g.data)].filter(Boolean);

  const videoHtml = !vid
    ? ''
    : isDesktop
      ? `<a class="video-link" href="https://www.youtube.com/watch?v=${vid}" target="_blank" rel="noopener">
           <img src="https://i.ytimg.com/vi/${vid}/hqdefault.jpg" alt="Video del producto" /><span>▶ Ver video en YouTube</span></a>`
      : `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${vid}" title="Video del producto" allowfullscreen
           allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe></div>`;

  paint(`
    <a class="back" href="#/productos">← Volver al inventario</a>
    <article class="card detail">
      <div class="gallery">
        <div class="main-photo">${fotos.length ? `<img id="mainPhoto" src="${esc(fotos[0])}" alt="${esc(p.nombre)}" />` : '<span class="ph big">📦</span>'}</div>
        ${fotos.length > 1 ? `<div class="thumbs">${fotos.map((f, i) => `<button class="thumb ${i === 0 ? 'active' : ''}" data-src="${esc(f)}"><img src="${esc(f)}" alt="Foto ${i + 1}" /></button>`).join('')}</div>` : ''}
      </div>
      <div class="info">
        <span class="pill e-${slug(p.estado)}">${esc(p.estado)}</span>
        <h1>${esc(p.nombre)}</h1>
        <p class="cat">${esc(p.categoria)}${p.codigo ? ` · Código ${esc(p.codigo)}` : ''}</p>
        <p class="price big">${fmtMoney(p.precio)} <small>/ ${esc((p.unidad || 'Unidad').toLowerCase())}</small></p>
        <dl>
          <dt>Stock</dt><dd class="stock ${s.cls}">${esc(p.stock)} · ${s.text}</dd>
          <dt>Stock mínimo</dt><dd>${p.stockMinimo ?? '—'}</dd>
          <dt>Costo</dt><dd>${p.costo ? fmtMoney(p.costo) : '—'}</dd>
          <dt>Ganancia por unidad</dt><dd>${margen != null ? fmtMoney(margen) : '—'}</dd>
          <dt>Proveedor</dt><dd>${esc(p.proveedor) || '—'}</dd>
          <dt>Actualizado</dt><dd>${fmtDate(p.updatedAt)}</dd>
        </dl>
        ${p.descripcion ? `<h3>Descripción</h3><p class="desc">${esc(p.descripcion)}</p>` : ''}
        <div class="actions">
          <a class="btn primary" href="#/productos/${encodeURIComponent(p.id)}/editar">✏️ Editar producto</a>
        </div>
      </div>
      ${videoHtml ? `<div class="video-wrap"><h3>Video del producto</h3>${videoHtml}</div>` : ''}
    </article>
  `);

  document.querySelector('.thumbs')?.addEventListener('click', (e) => {
    const b = e.target.closest('.thumb');
    if (!b) return;
    document.getElementById('mainPhoto').src = b.dataset.src;
    document.querySelectorAll('.thumb').forEach((t) => t.classList.toggle('active', t === b));
  });
}

async function formView(id) {
  const editing = !!id;
  paint('<p class="loading">Cargando…</p>');

  let p = { categoria: CATEGORIAS[0], unidad: UNIDADES[0], estado: 'Disponible', stock: 0, stockMinimo: 5, galeria: [] };
  if (editing) {
    try {
      p = await backend.getProduct(user.uid, id);
    } catch (e) {
      toast(e.message, 'error');
    }
    if (!p) {
      toast('Ese producto no existe', 'error');
      return go('#/productos');
    }
  }
  let portada = p.portada || '';
  let galeria = [...(p.galeria || [])];

  paint(`
    <a class="back" href="${editing ? `#/productos/${encodeURIComponent(id)}` : '#/productos'}">← Volver</a>
    <form class="card form" id="productForm" novalidate>
      <h1>${editing ? 'Editar producto' : 'Nuevo producto'}</h1>

      <h2 class="section">Datos generales</h2>
      <div class="row">
        <label class="grow">Nombre del producto *
          <input name="nombre" required maxlength="120" value="${esc(p.nombre)}" placeholder="Camiseta estampada" />
        </label>
        <label>Código / SKU
          <input name="codigo" maxlength="40" value="${esc(p.codigo)}" placeholder="CAM-001" />
        </label>
      </div>
      <div class="row">
        <label>Categoría *
          <select name="categoria">${opts(CATEGORIAS, p.categoria)}</select>
        </label>
        <label>Unidad de medida *
          <select name="unidad">${opts(UNIDADES, p.unidad)}</select>
        </label>
        <label>Estado *
          <select name="estado">${opts(ESTADOS, p.estado)}</select>
        </label>
      </div>

      <h2 class="section">Precio e inventario</h2>
      <div class="row">
        <label>Precio de venta ($) *
          <input name="precio" type="number" min="0" step="0.01" required value="${esc(p.precio)}" placeholder="0.00" />
        </label>
        <label>Costo ($)
          <input name="costo" type="number" min="0" step="0.01" value="${esc(p.costo)}" placeholder="0.00" />
        </label>
        <label>Stock actual *
          <input name="stock" type="number" min="0" step="1" required value="${esc(p.stock)}" />
        </label>
        <label>Stock mínimo
          <input name="stockMinimo" type="number" min="0" step="1" value="${esc(p.stockMinimo)}" />
        </label>
      </div>
      <div class="row">
        <label class="grow">Proveedor
          <input name="proveedor" maxlength="100" value="${esc(p.proveedor)}" placeholder="Distribuidora Ejemplo" />
        </label>
      </div>
      <label>Descripción
        <textarea name="descripcion" rows="4" maxlength="2000" placeholder="Material, tallas, colores, detalles…">${esc(p.descripcion)}</textarea>
      </label>

      <h2 class="section">Imágenes y video</h2>
      <div class="media">
        <div>
          <p class="label">Portada <span class="muted">(se ve en la lista)</span></p>
          <div class="cover-box" id="coverBox"></div>
          <label class="btn small file">📷 Elegir portada<input type="file" id="coverInput" accept="image/*" hidden /></label>
        </div>
        <div class="grow">
          <p class="label">Galería de fotos <span class="muted">(máximo ${MAX_FOTOS})</span></p>
          <div class="gallery-edit" id="galleryBox"></div>
          <label class="btn small file" id="galleryBtn">🖼️ Agregar fotos<input type="file" id="galleryInput" accept="image/*" multiple hidden /></label>
        </div>
      </div>
      <label>Video de YouTube (opcional)
        <input name="video" type="url" value="${esc(p.video)}" placeholder="https://www.youtube.com/watch?v=..." />
      </label>

      <p class="error" id="formError" hidden></p>
      <div class="actions">
        <a class="btn ghost" href="${editing ? `#/productos/${encodeURIComponent(id)}` : '#/productos'}">Cancelar</a>
        <button class="btn primary" type="submit">${editing ? 'Guardar cambios' : 'Guardar producto'}</button>
      </div>
      ${editing && p.updatedAt ? `<p class="muted small">Última modificación: ${fmtDate(p.updatedAt)}</p>` : ''}
    </form>
  `);

  const form = document.getElementById('productForm');
  const $err = document.getElementById('formError');
  const fail = (m) => { $err.textContent = m; $err.hidden = false; $err.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  const drawCover = () => {
    document.getElementById('coverBox').innerHTML = portada
      ? `<img src="${esc(portada)}" alt="Portada" /><button type="button" class="remove" id="rmCover" title="Quitar portada">✕</button>`
      : '<span class="ph">📦</span>';
    document.getElementById('rmCover')?.addEventListener('click', () => { portada = ''; drawCover(); });
  };
  const drawGallery = () => {
    document.getElementById('galleryBox').innerHTML = galeria.length
      ? galeria.map((g, i) => `<div class="g-item"><img src="${esc(g.data)}" alt="Foto ${i + 1}" /><button type="button" class="remove" data-rm="${i}" title="Quitar foto">✕</button></div>`).join('')
      : '<p class="muted small">Sin fotos todavía.</p>';
    document.getElementById('galleryBtn').classList.toggle('disabled', galeria.length >= MAX_FOTOS);
  };
  document.getElementById('galleryBox').addEventListener('click', (e) => {
    const i = e.target.closest('[data-rm]')?.dataset.rm;
    if (i == null) return;
    galeria.splice(Number(i), 1);
    drawGallery();
  });
  drawCover();
  drawGallery();

  document.getElementById('coverInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      portada = await compressImage(file);
      drawCover();
    } catch (err) {
      fail(err.message);
    }
  });
  document.getElementById('galleryInput').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    const free = MAX_FOTOS - galeria.length;
    if (files.length > free) toast(`Solo se agregaron ${Math.max(free, 0)} foto(s): el máximo es ${MAX_FOTOS}.`, 'error');
    for (const f of files.slice(0, Math.max(free, 0))) {
      try {
        galeria.push({ data: await compressImage(f) });
      } catch (err) {
        fail(err.message);
      }
    }
    drawGallery();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const num = (k) => (fd.get(k) === '' ? null : Number(fd.get(k)));
    const data = {
      nombre: fd.get('nombre').trim(),
      codigo: fd.get('codigo').trim(),
      categoria: fd.get('categoria'),
      unidad: fd.get('unidad'),
      estado: fd.get('estado'),
      precio: num('precio'),
      costo: num('costo'),
      stock: num('stock'),
      stockMinimo: num('stockMinimo'),
      proveedor: fd.get('proveedor').trim(),
      descripcion: fd.get('descripcion').trim(),
      video: fd.get('video').trim(),
      portada,
      miniatura: portada || galeria[0]?.data || ''
    };
    if (!data.nombre) return fail('El nombre del producto es obligatorio.');
    if (data.precio == null || data.precio < 0) return fail('Escribe un precio de venta válido.');
    if (data.stock == null || data.stock < 0 || !Number.isInteger(data.stock)) return fail('El stock debe ser un número entero de 0 o más.');
    if (data.costo != null && data.costo < 0) return fail('El costo no puede ser negativo.');
    if (data.video && !youtubeId(data.video)) return fail('El enlace del video debe ser de YouTube.');

    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    try {
      let pid = id;
      if (editing) {
        await backend.updateProduct(user.uid, id, data, galeria);
        toast('Cambios guardados ✔');
      } else {
        pid = await backend.createProduct(user.uid, data, galeria);
        toast('Producto guardado ✔');
      }
      go(`#/productos/${encodeURIComponent(pid)}`);
    } catch (err) {
      fail(err.message);
      btn.disabled = false;
      btn.textContent = editing ? 'Guardar cambios' : 'Guardar producto';
    }
  });
}

function render() {
  const hash = location.hash || '#/';
  const publicRoutes = ['#/login', '#/registro'];

  if (!user) {
    if (!publicRoutes.includes(hash)) return go('#/login');
    return authView(hash === '#/registro' ? 'registro' : 'login');
  }
  if (publicRoutes.includes(hash) || hash === '#/' || hash === '#') return go('#/productos');

  if (hash === '#/productos') return listView();
  if (hash === '#/productos/nuevo') return formView(null);
  let m = hash.match(/^#\/productos\/([^/]+)\/editar$/);
  if (m) return formView(decodeURIComponent(m[1]));
  m = hash.match(/^#\/productos\/([^/]+)$/);
  if (m) return detailView(decodeURIComponent(m[1]));
  return go('#/productos');
}

(async function start() {
  try {
    backend = await getBackend();
  } catch (e) {
    $app.innerHTML = `<div class="auth-wrap"><div class="card"><h2>Error de configuración</h2><p>${esc(e.message)}</p></div></div>`;
    return;
  }
  backend.onAuthChange((u) => {
    user = u;
    render();
  });
  window.addEventListener('hashchange', render);
})();