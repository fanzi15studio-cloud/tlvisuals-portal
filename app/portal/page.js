'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/* ====== Drive ====== */
const fichierUrl = (id) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
const vignetteUrl = (id) => `/api/vignette?id=${id}`;
const miniUrl = (id) => `/api/vignette?id=${id}&mini=1`;
const dossierUrl = (id) => `https://drive.google.com/drive/folders/${id}`;
const lecteurUrl = (id) => `https://drive.google.com/file/d/${id}/preview`;

/* ====== Formats ====== */
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const duree = (s) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')}` : `${Math.round(s)} s`);
const taille = (o) => (o >= 1e9 ? `${(o / 1e9).toFixed(1).replace('.', ',')} Go` : `${Math.max(1, Math.round(o / 1e6))} Mo`);
const joli = (t) => (/\s/.test(t) ? t : t.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()));
const groupeJoli = (g) => g.replace(/^(\d+)\s*-\s*/, '$1 · ');
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function dateDe(s) {
  const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const d = m ? new Date(+m[3], m[2] - 1, +m[1]) : s ? new Date(s) : null;
  return d && !isNaN(d) ? d : null;
}
const dateLongue = (s) => dateDe(s)?.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) || s || '';

function montant(m, devise) {
  const n = parseFloat(String(m).replace(/[^\d.,-]/g, '').replace(',', '.'));
  return isNaN(n) ? `${m} ${devise}` : `${n.toLocaleString('fr-CH', { maximumFractionDigits: 2 })} ${devise === 'EUR' ? '€' : devise}`;
}

function pastille(statut) {
  const s = statut.toLowerCase();
  if (/pay|sign|dispon/.test(s)) return ['ok', s.startsWith('pay') ? 'Payé' : s.startsWith('sign') ? 'Signé' : 'Disponible'];
  if (/envoy/.test(s)) return ['sent', 'Envoyé'];
  return ['wait', s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())];
}

function couleurTexte(hex) {
  const m = String(hex).replace('#', '').match(/^([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
  if (!m) return '#1b1c3a';
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1b1c3a' : '#f3eee4';
}

const WHATSAPP = '33781992812';
const MAIL = 'contact@thomasloiseauvisuals.com';
const ETAPES = ['Tournage', 'Montage', 'Musique', 'Validation', 'Livraison'];

// Logo client détouré dans le navigateur (27/11) : le fond uni du fichier (blanc, gris, couleur) touché par les bords
// devient transparent, le logo se pose sur le blanc du portail. Un logo surtout clair garde un bandeau sombre.
function detoure(img) {
  try {
    const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
    const im = x.getImageData(0, 0, w, h), d = im.data;
    // fond = couleur des coins, s'ils sont opaques et proches entre eux
    const coins = [0, w - 1, (h - 1) * w, h * w - 1].map((p) => p * 4);
    let fond = null;
    if (coins.every((p) => d[p + 3] > 240)) {
      const [r0, g0, b0] = [d[coins[0]], d[coins[0] + 1], d[coins[0] + 2]];
      if (coins.every((p) => Math.abs(d[p] - r0) + Math.abs(d[p + 1] - g0) + Math.abs(d[p + 2] - b0) < 45)) fond = [r0, g0, b0];
    }
    if (fond) {
      const ecart = (p) => Math.abs(d[p] - fond[0]) + Math.abs(d[p + 1] - fond[1]) + Math.abs(d[p + 2] - fond[2]);
      const vu = new Uint8Array(w * h), pile = [];
      for (let X = 0; X < w; X++) pile.push(X, (h - 1) * w + X);
      for (let Y = 0; Y < h; Y++) pile.push(Y * w, Y * w + w - 1);
      while (pile.length) {
        const q = pile.pop(); if (vu[q]) continue; vu[q] = 1;
        const e = ecart(q * 4); if (e > 70) continue;
        d[q * 4 + 3] = e < 30 ? 0 : Math.round(255 * (e - 30) / 40); // bord adouci
        const X = q % w, Y = (q - X) / w;
        if (X > 0) pile.push(q - 1); if (X < w - 1) pile.push(q + 1);
        if (Y > 0) pile.push(q - w); if (Y < h - 1) pile.push(q + w);
      }
      x.putImageData(im, 0, 0);
    }
    // logo surtout blanc ou argent : illisible sur le blanc, il garde un bandeau sombre
    let clair = 0, n = 0;
    for (let p = 0; p < d.length; p += 16) {
      if (d[p + 3] <= 128) continue; n++;
      if (0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2] > 200 && Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]) < 40) clair++;
    }
    return { src: fond ? c.toDataURL('image/png') : null, fond: n && clair / n > 0.35 ? '#141412' : '#ffffff' };
  } catch {
    return null; // logo hébergé ailleurs : illisible pour le canvas, on le laisse tel quel
  }
}

/* ====== Icônes ====== */
const IcoDl = () => (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 2v8m0 0 3.5-3.5M8 10 4.5 6.5M2.5 13.5h11" /></svg>);
const IcoLock = () => (<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>);

/* ====== Cartes ====== */
function Carte({ item, onOpen }) {
  const v = item.versions[0];
  const m = item.titre.match(/^(.+?)\s+·\s+(.+)$/);
  return (
    <button className="card" onClick={() => onOpen(item)}>
      <span className={`shot${v.vertical ? ' v' : ''}`}>
        <img src={vignetteUrl(v.poster)} alt="" loading="lazy" />
        <span className="play"><i /></span>
        {v.duree > 0 && <span className="dur mono">{mmss(v.duree)}</span>}
      </span>
      {m && !v.vertical && <span className="num">{m[1].toUpperCase()}</span>}
      <span className="t">{joli(m ? m[2] : item.titre)}</span>
      {!v.vertical && (
        <span className="sub">
          {item.versions.length > 1 && <span className="tag">{item.versions.length} versions</span>}
          {item.srt && <span className="tag">Sous-titres FR</span>}
        </span>
      )}
    </button>
  );
}

function Collection({ p, onOpen, verrou }) {
  const [groupe, setGroupe] = useState(null);
  const { items, groupes } = p.collection;
  const vus = items.filter((i) => !groupe || i.groupe === groupe);
  const paysage = vus.filter((i) => !i.versions[0].vertical);
  const vertical = vus.filter((i) => i.versions[0].vertical);
  return (
    <section className="block wrap" id={slug(p.nom)}>
      <div className="head">
        <div><span className="lbl">{vertical.length && !paysage.length ? 'Vidéos verticales' : 'Vidéos'}</span><h2>{p.nom}</h2></div>
        {!verrou && <a className="btn dl" href={dossierUrl(p.ref.dossier)} target="_blank" rel="noopener"><IcoDl /> Tout télécharger</a>}
      </div>
      {groupes.length > 0 && (
        <div className="chips">
          {[null, ...groupes].map((g) => (
            <button key={g || 'tout'} className={`chip${g === groupe ? ' on' : ''}`} onClick={() => setGroupe(g)}>
              {g ? groupeJoli(g) : 'Tout'}<small>{items.filter((i) => !g || i.groupe === g).length}</small>
            </button>
          ))}
        </div>
      )}
      {paysage.length > 0 && <div className="grid">{paysage.map((i) => <Carte key={i.versions[0].id} item={i} onOpen={onOpen} />)}</div>}
      {vertical.length > 0 && <div className="vgrid">{vertical.map((i) => <Carte key={i.versions[0].id} item={i} onOpen={onOpen} />)}</div>}
    </section>
  );
}

/* ====== Photos ====== */
function Galerie({ p, onOpen, verrou }) {
  return (
    <section className="block wrap" id={slug(p.nom)}>
      <div className="head">
        <div><span className="lbl">Photos · {p.photos.length}</span><h2>{p.nom}</h2></div>
        {!verrou && <a className="btn dl" href={dossierUrl(p.ref.dossier)} target="_blank" rel="noopener"><IcoDl /> Tout télécharger</a>}
      </div>
      <div className="pgrid">
        {p.photos.map((f, i) => (
          <button key={f.id} className={`ph${f.vertical ? ' v' : ''}`} onClick={() => onOpen({ liste: p.photos, i })} aria-label={`Voir la photo ${i + 1} sur ${p.photos.length}`}>
            <img src={miniUrl(f.id)} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </section>
  );
}

// Visionneuse plein écran : photo HD, flèches (clavier ←/→, glisser au doigt), téléchargement de la photo affichée.
function Visionneuse({ liste, depart, verrou, onClose }) {
  const [i, setI] = useState(depart);
  const f = liste[i];
  const aller = (d) => setI((n) => (n + d + liste.length) % liste.length);
  const doigt = useRef(null);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') aller(1); if (e.key === 'ArrowLeft') aller(-1); };
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]); // eslint-disable-line react-hooks/exhaustive-deps
  // la photo suivante se charge en arrière-plan : le passage de l'une à l'autre est immédiat
  useEffect(() => { new Image().src = vignetteUrl(liste[(i + 1) % liste.length].id); }, [i, liste]);
  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={`Photo ${i + 1} sur ${liste.length}`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => { doigt.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (doigt.current ?? 0); if (Math.abs(dx) > 50) aller(dx < 0 ? 1 : -1); }}>
      <div className="lb-top">
        <span className="mono">{String(i + 1).padStart(2, '0')} / {String(liste.length).padStart(2, '0')}</span>
        <div className="row">
          {verrou ? <span className="locked"><IcoLock /> Téléchargement après règlement</span>
            : <a className="btn go" href={fichierUrl(f.id)}><IcoDl /> Télécharger{f.taille ? ` · ${taille(f.taille)}` : ''}</a>}
          <button className="x lb-x" onClick={onClose} aria-label="Fermer">×</button>
        </div>
      </div>
      <img key={f.id} className="lb-img" src={vignetteUrl(f.id)} alt={`Photo ${i + 1}`} onClick={(e) => e.stopPropagation()} />
      {liste.length > 1 && <>
        <button className="lb-nav prev" onClick={() => aller(-1)} aria-label="Photo précédente">‹</button>
        <button className="lb-nav next" onClick={() => aller(1)} aria-label="Photo suivante">›</button>
      </>}
    </div>
  );
}

/* ====== Lecteur ====== */
function Lecteur({ item, verrou, onClose }) {
  const [n, setN] = useState(0);
  const v = item.versions[n];
  const m = item.titre.match(/^(.+?)\s+·\s+(.+)$/);
  // Les commandes de Drive ont besoin d'une place minimale, sinon elles sortent du cadre : au doigt, 460 px de large
  // (cadre vertical) ou 420 px de haut (cadre horizontal) ; à la souris, 400 × 300. Plus petit, Drive est dessiné à
  // cette taille puis réduit pour tenir dans le cadre.
  const cadre = useRef(null);
  const [echelle, setEchelle] = useState(1);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      const { width: l, height: h } = e.contentRect;
      const s = matchMedia('(pointer: coarse)').matches ? (h >= l ? l / 460 : h / 420) : Math.min(l / 400, h / 300);
      setEchelle(Math.min(1, s));
    });
    ro.observe(cadre.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`player${v.vertical ? ' vert' : ''}`} role="dialog" aria-modal="true" aria-label={item.titre}>
        <div className="screen">
          {/* lecteur intégrable de Drive : Drive refuse la lecture directe depuis un autre site, et adapte ici la qualité au débit */}
          <div className="cadre" ref={cadre}>
            <iframe key={v.id} src={lecteurUrl(v.id)} title={item.titre} allow="autoplay; fullscreen" allowFullScreen
              style={echelle < 1 ? { width: `${100 / echelle}%`, height: `${100 / echelle}%`, transform: `scale(${echelle})` } : undefined} />
          </div>
        </div>
        <div className="side">
          <div><span className="lbl">{m ? m[1] : item.groupe ? groupeJoli(item.groupe) : 'Vidéo'}</span><h2>{joli(m ? m[2] : item.titre)}</h2></div>
          {item.versions.length > 1 && (
            <div className="seg"><span className="lbl">Version</span>
              {item.versions.map((x, i) => <button key={x.id} className={i === n ? 'on' : ''} onClick={() => setN(i)}>{x.label ? x.label.replace(/^./, (c) => c.toUpperCase()) : 'Version principale'}</button>)}
            </div>
          )}
          <dl className="fiche mono">
            {v.duree > 0 && <><dt>Durée</dt><dd>{duree(v.duree)}</dd></>}
            <dt>Format</dt><dd>{v.vertical ? 'Vertical 9:16' : 'Paysage 16:9'}</dd>
            {item.srt && <><dt>Sous-titres</dt><dd>Français (.srt)</dd></>}
            {v.taille > 0 && <><dt>Fichier</dt><dd>MP4 · {taille(v.taille)}</dd></>}
          </dl>
          <div className="dlbox"><span className="lbl">Télécharger</span>
            {verrou ? (
              <div className="locked"><IcoLock /> Le téléchargement s'ouvre dès le règlement de la facture en attente. La lecture reste libre.</div>
            ) : (
              <>
                <a className="dlopt" href={fichierUrl(v.id)}><b>{joli(item.titre)}{v.label ? ` (${v.label})` : ''}</b><small>MP4{v.taille ? ` · ${taille(v.taille)}` : ''} · qualité de livraison</small><span><IcoDl /></span></a>
                {item.srt && <a className="dlopt" href={fichierUrl(item.srt)}><b>Sous-titres .srt</b><small>Français · pour YouTube</small><span><IcoDl /></span></a>}
              </>
            )}
          </div>
        </div>
        <button className="x" onClick={onClose} aria-label="Fermer le lecteur">×</button>
      </div>
    </div>
  );
}

/* ====== Page ====== */
export default function PortalPage() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [essaiLogo, setEssaiLogo] = useState(0);
  const [fondAuto, setFondAuto] = useState(null);
  const [logoNet, setLogoNet] = useState(null);

  useEffect(() => {
    const code = sessionStorage.getItem('tlv_code');
    if (!code) return router.replace('/');
    fetch('/api/client?code=' + encodeURIComponent(code))
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then(setData)
      .catch(() => { sessionStorage.removeItem('tlv_code'); router.replace('/'); });
  }, [router]);

  const vue = useMemo(() => {
    if (!data) return null;
    const { projets, paiements, client } = data;
    const enCours = projets.filter((p) => p.statut === 'en_cours');
    const dispo = projets.filter((p) => p.statut !== 'en_cours');
    const collections = dispo.filter((p) => p.collection?.items.length);
    const filmsP = dispo.filter((p) => !p.collection && p.ref?.fichier && (p.media ? p.media.mime?.startsWith('video/') : /vid/i.test(p.type)));
    const films = filmsP.map((p) => ({ titre: p.nom, date: p.date, srt: null,
      versions: [{ id: p.ref.fichier, poster: p.ref.fichier, label: null, duree: p.media?.duree || 0, taille: p.media?.taille || 0, vertical: p.media?.vertical || false }] }));
    const galeries = dispo.filter((p) => p.photos?.length);
    const liens = dispo.filter((p) => !collections.includes(p) && !filmsP.includes(p) && !galeries.includes(p));
    // à la une : la livraison la plus récente (film seul, ou dernière vidéo paysage du dossier le plus récent)
    const candidats = [
      ...films.filter((f) => !f.versions[0].vertical).map((f) => [dateDe(f.date), f]),
      ...collections.map((c) => {
        // vidéos du dossier lui-même d'abord : un sous-dossier (ex. ambiance) ne doit pas passer « à la une »
        const h = c.collection.items.filter((i) => !i.versions[0].vertical);
        return [dateDe(c.date), h.filter((i) => !i.groupe).at(-1) || h.at(-1)];
      }),
    ].filter(([, it]) => it).sort((a, b) => (b[0] || 0) - (a[0] || 0));
    const toutes = [...films, ...collections.flatMap((c) => c.collection.items)];
    return {
      enCours, collections, films, liens, galeries,
      nbPhotos: galeries.reduce((n, g) => n + g.photos.length, 0),
      une: candidats[0] ? { item: candidats[0][1], date: candidats[0][0] } : null,
      verrou: client.telechargement.startsWith('apr') && paiements.some((p) => !/pay/i.test(p.statut)),
      nbPaysage: toutes.filter((i) => !i.versions[0].vertical).length,
      nbVertical: toutes.filter((i) => i.versions[0].vertical).length,
    };
  }, [data]);

  if (!vue) return <div className="etat"><span className="spin" aria-label="Chargement" /></div>;

  const { client, documents, paiements } = data;
  const { enCours, collections, films, liens, galeries, une, verrou } = vue;
  const fond = client.couleur || fondAuto || '#ffffff';
  const idLogo = client.logo && client.logo.match(/[\w-]{25,}/)?.[0];
  const logos = !client.logo ? ['png', 'svg'].map((e) => `/logos/${slug(client.entreprise)}.${e}`)
    : [/drive\.google/.test(client.logo) && idLogo ? vignetteUrl(idLogo) : client.logo];
  const logo = logos[essaiLogo];
  const nav = [...galeries.map((g) => [slug(g.nom), 'Photos']), films.length && ['films', 'Films'], ...collections.map((c) => [slug(c.nom), c.nom]),
    enCours.length && ['en-cours', 'En cours'], (documents.length || paiements.length) && ['documents', 'Documents']].filter(Boolean);
  const prenom = (client.contact || '').split(/\s+/)[0];
  const initiales = (client.contact || client.entreprise).split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="brand" href="#haut"><img src="/tlv-noir.png" alt="TL Visuals" /><span>Espace client</span></a>
          <nav className="nav">{nav.map(([id, l]) => <a key={id} href={`#${id}`}>{l}</a>)}</nav>
          <div className="me">
            <a className="ghost contact" href="#contact">Contact</a>
            <span className="avatar" aria-hidden="true">{initiales}</span><span className="who">{client.contact}</span>
            <button className="ghost" onClick={() => { sessionStorage.removeItem('tlv_code'); router.replace('/'); }}>Déconnexion</button>
          </div>
        </div>
      </header>

      <main id="haut">
        <section className="cover" style={{ background: fond, color: couleurTexte(fond), '--fond': fond, '--txt': couleurTexte(fond) }}>
          <div className={`wrap${logo ? '' : ' nologo'}`}>
            {logo && <img key={logo} src={logoNet || logo} alt={client.entreprise} onError={() => setEssaiLogo((n) => n + 1)} onLoad={(e) => { if (logoNet) return; const r = detoure(e.currentTarget); if (r) { setFondAuto(r.fond); if (r.src) setLogoNet(r.src); } }} />}
            <div>
              {prenom && <span className="lbl">Bonjour {prenom}</span>}
              <h1>{client.entreprise}</h1>
              <p>Tout ce que nous avons réalisé pour vous, à regarder ici ou à télécharger.</p>
              <div className="counts">
                {vue.nbPhotos > 0 && <span><b>{vue.nbPhotos}</b>{vue.nbPhotos > 1 ? 'photos' : 'photo'}</span>}
                {vue.nbPaysage > 0 && <span><b>{vue.nbPaysage}</b>{vue.nbPaysage > 1 ? 'vidéos' : 'vidéo'}</span>}
                {vue.nbVertical > 0 && <span><b>{vue.nbVertical}</b>{vue.nbVertical > 1 ? 'vidéos verticales' : 'vidéo verticale'}</span>}
                {enCours.length > 0 && <span className="live"><b>{enCours.length}</b>en cours</span>}
              </div>
            </div>
          </div>
        </section>

        {une && (
          <section className="hero wrap" aria-label="Dernière livraison">
            <div className="hero-card">
              <button className="hero-shot" onClick={() => setOuvert(une.item)} aria-label={`Lire ${une.item.titre}`}>
                <img src={vignetteUrl(une.item.versions[0].poster)} alt="" /><span className="play"><i /></span>
              </button>
              <div className="hero-txt">
                <span className="lbl new">Dernière livraison{une.date ? ` · ${une.date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</span>
                <h2>{joli(une.item.titre)}</h2>
                <dl className="fiche mono">
                  {une.item.versions[0].duree > 0 && <><dt>Durée</dt><dd>{duree(une.item.versions[0].duree)}</dd></>}
                  {une.item.versions.length > 1 && <><dt>Versions</dt><dd>{une.item.versions.length} versions à choisir dans le lecteur</dd></>}
                  {une.item.srt && <><dt>Sous-titres</dt><dd>Français</dd></>}
                </dl>
                <div className="row"><button className="btn go" onClick={() => setOuvert(une.item)}>▶ Regarder</button></div>
              </div>
            </div>
          </section>
        )}

        {galeries.map((p) => <Galerie key={p.nom} p={p} onOpen={setPhoto} verrou={verrou} />)}

        {films.length > 0 && (
          <section className="block wrap" id="films">
            <div className="head"><div><span className="lbl">Films</span><h2>Vos films</h2></div></div>
            {/* films verticaux en vignettes 9:16 comme les shorts, pas en cartes géantes */}
            {films.some((f) => !f.versions[0].vertical) && <div className="grid">{films.filter((f) => !f.versions[0].vertical).map((f) => <Carte key={f.versions[0].id} item={f} onOpen={setOuvert} />)}</div>}
            {films.some((f) => f.versions[0].vertical) && <div className="vgrid">{films.filter((f) => f.versions[0].vertical).map((f) => <Carte key={f.versions[0].id} item={f} onOpen={setOuvert} />)}</div>}
          </section>
        )}

        {collections.map((p) => <Collection key={p.nom} p={p} onOpen={setOuvert} verrou={verrou} />)}

        {enCours.length > 0 && (
          <section className="block wrap" id="en-cours">
            <div className="head"><div><span className="lbl">En cours</span><h2>Ce qui arrive</h2></div></div>
            <div className="wips">
              {enCours.map((p) => {
                const e = p.etape ? ETAPES.findIndex((x) => x.toLowerCase().startsWith(p.etape.toLowerCase().slice(0, 4))) : -1;
                return (
                  <div className={`wip${e >= 0 ? '' : ' seul'}`} key={p.nom}>
                    <div><span className="lbl new">En production</span><h3>{p.nom || 'Projet en préparation'}</h3>{p.date && <p>Prévu pour le {dateLongue(p.date)}</p>}</div>
                    {e >= 0 && (
                      <ol className="steps">
                        {ETAPES.map((x, i) => (
                          <li key={x} className={i < e ? 'done' : i === e ? 'now' : ''}>
                            <span className="dot">{i < e ? '✓' : ''}</span><span>{x}</span><span className="mono">{i < e ? 'fait' : i === e ? 'en cours' : 'à venir'}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {liens.length > 0 && (
          <section className="block wrap" id="liens">
            <div className="head"><div><span className="lbl">Autres livrables</span><h2>Liens et fichiers</h2></div></div>
            <div className="docs">
              {liens.map((p, i) => (
                <div className="doc" key={i}>
                  <span className="ico">{(p.type || 'lien').slice(0, 4).toUpperCase()}</span>
                  <span><b>{p.nom}</b><small>{[p.type, dateLongue(p.date)].filter(Boolean).join(' · ')}</small></span>
                  <span />
                  {p.lien ? <a className="btn dl" href={p.lien} target="_blank" rel="noopener">Ouvrir ↗</a> : <span />}
                </div>
              ))}
            </div>
          </section>
        )}

        {(documents.length > 0 || paiements.length > 0) && (
          <section className="block wrap" id="documents">
            <div className="head"><div><span className="lbl">Documents</span><h2>Contrats et factures</h2></div></div>
            <div className="docs">
              {documents.map((d) => { const [c, l] = pastille(d.statut); return (
                <div className="doc" key={'d' + d.id}>
                  <span className="ico">PDF</span>
                  <span><b>{d.nom}</b><small>{[d.type, dateLongue(d.date)].filter(Boolean).join(' · ')}</small></span>
                  <span className={`pill ${c}`}>{l}</span>
                  {d.lien ? <a className="btn dl" href={d.lien} target="_blank" rel="noopener">Ouvrir ↗</a> : <span />}
                </div>
              ); })}
              {paiements.map((p) => { const [c, l] = pastille(p.statut); return (
                <div className="doc" key={'p' + p.id}>
                  <span className="ico">{p.devise === 'EUR' ? '€' : p.devise}</span>
                  <span><b>{p.label}</b><small>{[montant(p.montant, p.devise), dateLongue(p.date)].filter(Boolean).join(' · ')}</small></span>
                  <span className={`pill ${c}`}>{l}</span>
                  {p.lien ? <a className="btn dl" href={p.lien} target="_blank" rel="noopener">Ouvrir ↗</a> : <span />}
                </div>
              ); })}
            </div>
          </section>
        )}
        <section className="block wrap" id="contact">
          <div className="contact-card">
            <div>
              <span className="lbl">Contact</span>
              <h2>Une question, un souci ?</h2>
              <p>Écrivez-nous directement, par WhatsApp ou par e-mail.</p>
            </div>
            <div className="row">
              <a className="btn wa" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Bonjour Thomas, c'est ${prenom || client.entreprise} (${client.entreprise}). `)}`} target="_blank" rel="noopener">
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>
                WhatsApp
              </a>
              <a className="btn dl" href={`mailto:${MAIL}?subject=${encodeURIComponent(`Espace client · ${client.entreprise}`)}`}>
                <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
                E-mail
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer><div className="wrap"><span>TL Visuals · Thomas Loiseau · <a href="https://thomasloiseauvisuals.com" target="_blank" rel="noopener">thomasloiseauvisuals.com</a></span><span>Contact : <a href={`mailto:${MAIL}`}>{MAIL}</a></span></div></footer>

      {ouvert && <Lecteur item={ouvert} verrou={verrou} onClose={() => setOuvert(null)} />}
      {photo && <Visionneuse liste={photo.liste} depart={photo.i} verrou={verrou} onClose={() => setPhoto(null)} />}
    </>
  );
}
