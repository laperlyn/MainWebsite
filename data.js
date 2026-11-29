/* ===== Supabase config: paste your values (Supabase → Project Settings → API) =====
   Use the "anon public" key ONLY. Never put the service_role key in frontend code. */
const SUPABASE_URL = 'https://ixlxnjmlbhvyotfvzkef.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml4bHhuam1sYmh2eW90ZnZ6a2VmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM0NDE4NzQsImV4cCI6MjEwOTAxNzg3NH0.haBXxkv8nwCQ8_kScwXAoPPMTZ0qXb0tnlSbv4ibKy0';
const IMAGE_BUCKET = 'product-images';

/* ===== UPI payment details (the ID printed on your mom's QR / shown in her UPI app) ===== */
const UPI_ID = 'yourname@bank';
const UPI_PAYEE = 'La Perlyn';

const NO_IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='5'%3E%3Crect width='4' height='5' fill='%23eee'/%3E%3C/svg%3E";
const NO_PRODUCTS_HTML = `<div class="empty-state"><h2>Sarees unavailable</h2><p>We couldn't load the collection right now. Please refresh in a moment.</p></div>`;

/* ---------- tiny Supabase REST helper (no library needed) ---------- */
const sb = {
  headers(extra = {}) { return { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, ...extra }; },
  async select(table, query) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, { headers: this.headers() });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async insert(table, row) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
      body: JSON.stringify(row)
    });
    if (!r.ok) throw new Error(await r.text());
  }
};

function imageUrl(f) {
  if (/^https?:/i.test(f)) return f;
  return `${SUPABASE_URL}/storage/v1/object/public/${IMAGE_BUCKET}/${encodeURIComponent(f)}`;
}

/* DB row -> the shape the rest of the site already uses */
function normalizeProduct(r) {
  const imgs = (r.image_urls || []).map(imageUrl);
  return {
    id: r.id, slug: r.slug, name: r.name,
    category: r.category || '',
    price: Number(r.price),
    mrp: r.original_price ? Number(r.original_price) : null,
    images: imgs.length ? imgs : [NO_IMG],
    fabric: r.fabric || '-',
    desc: r.description || '',
    stock: r.stock_quantity == null ? 99 : r.stock_quantity,
    featured: !!r.is_featured
  };
}

let PRODUCTS = [];
let _loading = null;

function loadProducts() {
  if (!_loading) {
    _loading = sb.select('products', 'select=*&is_active=eq.true&order=is_featured.desc,created_at.desc,name.asc')
      .then(rows => { PRODUCTS = rows.map(normalizeProduct); pruneStale(); return PRODUCTS; })
      .catch(err => { console.error('Could not load products:', err); PRODUCTS = []; return PRODUCTS; });
  }
  return _loading;
}

/* drop cart/wishlist entries for products that no longer exist (e.g. old p1..p14 ids) */
function pruneStale() {
  if (!PRODUCTS.length) return;
  const cart = getCart(), keepC = cart.filter(l => getProduct(l.id));
  if (keepC.length !== cart.length) saveCart(keepC);
  const w = getWishlist(), keepW = w.filter(id => getProduct(id));
  if (keepW.length !== w.length) { store.set(LS_WISH, keepW); updateCounts(); }
}

function getProduct(id) { return PRODUCTS.find(p => p.id === id); }
