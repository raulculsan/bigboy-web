/* Presentation settings are data, never markup or access-control rules. */
(() => {
  'use strict';
  const SETTING_KEY = 'club_presentation_v1';
  const PALETTES = Object.freeze({
    gold: {label: 'Oro del club', color: '#dbba73', soft: '#efdaa7', light: '#866119', lightSoft: '#a27a30'},
    blue: {label: 'Azul eléctrico', color: '#8ebdff', soft: '#c3dcff', light: '#235f9c', lightSoft: '#477aab'},
    jade: {label: 'Jade', color: '#7ccbad', soft: '#b8ead7', light: '#207052', lightSoft: '#3d8869'},
    coral: {label: 'Coral', color: '#f5a58e', soft: '#ffd4c8', light: '#ac442a', lightSoft: '#c0654e'}
  });
  const DEFAULTS = Object.freeze({
    clubName: 'The Big Boy Rules', homeTitle: 'Inicio', membersTitle: 'Miembros',
    plansTitle: 'La sede del club', newsTitle: 'Al día', musicTitle: 'Nuestra música',
    accent: 'gold', density: 'comfortable', showNews: true, showPlans: true,
    showMusic: true, announcementEnabled: false, announcementTitle: '', announcementText: ''
  });
  const TEXT_LIMITS = {clubName: 40, homeTitle: 36, membersTitle: 36, plansTitle: 36, newsTitle: 36, musicTitle: 36, announcementTitle: 64, announcementText: 240};
  const cleanText = (value, fallback, limit) => typeof value === 'string' ? (value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, limit) || fallback) : fallback;
  function normalize(input) {
    let value = input;
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch { value = {}; } }
    if (!value || typeof value !== 'object' || Array.isArray(value)) value = {};
    const result = {...DEFAULTS};
    for (const [key, limit] of Object.entries(TEXT_LIMITS)) result[key] = cleanText(value[key], DEFAULTS[key], limit);
    for (const key of ['showNews', 'showPlans', 'showMusic', 'announcementEnabled']) result[key] = typeof value[key] === 'boolean' ? value[key] : DEFAULTS[key];
    result.accent = typeof value.accent === 'string' && Object.hasOwn(PALETTES, value.accent) ? value.accent : 'gold';
    result.density = value.density === 'compact' ? 'compact' : 'comfortable';
    return result;
  }
  function apply(settings) {
    const value = normalize(settings?.[SETTING_KEY]);
    const palette = PALETTES[value.accent], root = document.documentElement;
    root.dataset.clubAccent = value.accent;
    root.style.setProperty('--club-accent-color', palette.color);
    root.style.setProperty('--club-accent-soft', palette.soft);
    root.style.setProperty('--club-accent-light', palette.light);
    root.style.setProperty('--club-accent-light-soft', palette.lightSoft);
    root.dataset.clubDensity = value.density;
    const setText = (selector, text) => { const node = document.querySelector(selector); if (node && node.textContent !== text) node.textContent = text; };
    setText('#inicio .club-welcome .eyebrow', value.clubName);
    setText('#inicio .club-welcome h2', value.homeTitle);
    setText('#clubMembersTitle', value.membersTitle);
    setText('#clubhouseTitle', value.plansTitle === 'Próximos planes' ? 'La sede del club' : value.plansTitle);
    setText('#clubNewsTitle', value.newsTitle);
    setText('#inicio .spotify-panel h3', value.musicTitle);
    for (const [selector, key] of [['#noticias', 'showNews'], ['#inicio .clubhouse', 'showPlans'], ['#inicio .spotify-panel', 'showMusic']]) document.querySelector(selector)?.classList.toggle('club-section-disabled', !value[key]);
    const dashboard = document.querySelector('#inicio .club-dashboard');
    dashboard?.classList.toggle('club-dashboard-single', value.showMusic !== value.showPlans);
    dashboard?.classList.toggle('club-section-disabled', !value.showMusic && !value.showPlans);
    const notice = document.getElementById('clubAdminAnnouncement');
    if (notice) { notice.hidden = !value.announcementEnabled || !value.announcementText; setText('#clubAdminAnnouncement strong', value.announcementTitle || 'Aviso del club'); setText('#clubAdminAnnouncement p', value.announcementText); }
    return value;
  }
  globalThis.ClubPresentation = Object.freeze({SETTING_KEY, PALETTES, DEFAULTS, normalize, apply});
})();
