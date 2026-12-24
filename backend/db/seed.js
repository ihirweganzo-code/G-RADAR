const { insert, readDB } = require('./database');
const bcrypt = require('bcryptjs');
const config = require('../config');
const { buildLibraryRecords } = require('./library-data');

function seed() {
  console.log('Seeding database...');

  const db = readDB();

  if (db.admins.length === 0) {
    const hash = bcrypt.hashSync(config.defaultAdmin.password, 10);
    insert('admins', { username: config.defaultAdmin.username, password: hash });
    console.log(`Default admin created: ${config.defaultAdmin.username} / ${config.defaultAdmin.password}`);
  }

  if (db.games.length === 0) {
    const games = [
      { title: 'Grand Theft Auto VI', description: 'Rockstar returns to Vice City with Jason Duval and Lucia Caminos in a two-protagonist crime saga. The holiday event of the year.', genre: 'Open World · Action', platforms: 'PS5 · XSX', release_date: '2026-11-19', icon_svg: '<path d="M10 44 8 20l12 10 12-16 12 16 12-10-2 24z" fill="#ffc145" /><rect x="10" y="48" width="44" height="6" rx="2" fill="#ffc145" opacity=".65" />', featured: 1 },
      { title: "Marvel's Wolverine", description: "Insomniac goes brutal: melee-first combat and a much grittier tone than their Spider-Man outings, built for PS5.", genre: 'Action Adventure', platforms: 'PS5', release_date: '2026-10-16', icon_svg: '<g stroke="#ff3ea5" stroke-width="6" stroke-linecap="round"><path d="M14 52 50 12" /><path d="M26 54 56 22" /><path d="M8 44 40 8" /></g>', featured: 1 },
      { title: 'The Duskbloods', description: "FromSoftware's Switch 2 exclusive. Still mostly under wraps — reason enough to keep it locked on your radar.", genre: 'Action RPG · Exclusive', platforms: 'SWITCH 2', release_date: '2026-12-04', icon_svg: '<circle cx="30" cy="34" r="22" fill="#ff3ea5" /><circle cx="42" cy="26" r="17" fill="#1c1430" />', featured: 0 },
      { title: 'Control Resonant', description: 'Remedy re-enters the Oldest House. Details are thin, but any return to the Control universe is worth watching closely.', genre: 'Action Adventure', platforms: 'PC · PS5 · XSX', release_date: '2026-12-08', icon_svg: '<path d="M32 8 58 54H6z" fill="none" stroke="#4defff" stroke-width="4" stroke-linejoin="round" /><circle cx="32" cy="38" r="6" fill="#4defff" />', featured: 0 },
      { title: 'Fable', description: "Playground Games finally opens the gates of Albion. Playground's open-world craft meets long-running British humor.", genre: 'Open World RPG', platforms: 'XSX · PC', release_date: '2026-10-28', icon_svg: '<g transform="rotate(45 32 32)"><rect x="28" y="4" width="8" height="34" rx="2" fill="#4defff" /><rect x="18" y="38" width="28" height="6" rx="3" fill="#ffc145" /><rect x="28" y="44" width="8" height="14" rx="3" fill="#9c8fb8" /></g>', featured: 0 },
      { title: '007 First Light', description: "IO Interactive's origin story of a young Bond. Hitman's systemic stealth meets cinematic espionage set pieces.", genre: 'Spy Action', platforms: 'MULTI', release_date: '2027-03-27', icon_svg: '<circle cx="32" cy="32" r="18" fill="none" stroke="#ffc145" stroke-width="5" /><g stroke="#ffc145" stroke-width="5" stroke-linecap="round"><path d="M32 6v10" /><path d="M32 48v10" /><path d="M6 32h10" /><path d="M48 32h10" /></g><circle cx="32" cy="32" r="4" fill="#ffc145" />', featured: 0 },
    ];
    games.forEach(g => insert('games', g));
    console.log(`${games.length} games seeded.`);
  }

  if (db.news.length === 0) {
    const articles = [
      { title: 'GTA VI still locked in for November 19 — Vice City awaits', description: "After last year's delay, the window is holding. Expect the reimagined Miami to dominate the holiday conversation — and every other studio to get out of its way.", category: 'Release · Rockstar', source: 'ROCKSTAR GAMES', source_date: 'AUG 21', is_feature: 1 },
      { title: 'Fortnite links up with South Park', description: 'Cartman, Kenny, Stan, Kyle, and Butters hit the Item Shop alongside Quints, a new five-player LTM.', category: 'Crossover · Fortnite', source: 'EPIC GAMES', source_date: 'AUG 20', is_feature: 0 },
      { title: 'New Xbox controllers reportedly incoming', description: 'A next-gen Wireless Controller is said to be in testing, with an Elite Series 3 revision possibly behind it.', category: 'Hardware · Xbox', source: 'WINDOWS CENTRAL', source_date: 'AUG 19', is_feature: 0 },
      { title: 'A new Wolfenstein may be brewing at MachineGames', description: "Multiple reports point to a next entry in development. Nothing official yet — a lead worth watching.", category: 'Rumor · Bethesda', source: 'INDUSTRY REPORTS', source_date: 'AUG 18', is_feature: 0 },
      { title: 'Esports World Cup 2026 wraps in Paris', description: '25 events across 24 titles and a record $75M purse — the third edition closed out August 23.', category: 'Esports · EWC', source: 'EWC FOUNDATION', source_date: 'AUG 23', is_feature: 0 },
      { title: 'Black Flag remake talk resurfaces', description: 'A leaked domain registration fuels "Resynced" speculation. Ubisoft hasn\'t confirmed anything.', category: 'Rumor · Ubisoft', source: 'DOMAIN LEAK', source_date: 'AUG 17', is_feature: 0 },
    ];
    articles.forEach(a => insert('news', a));
    console.log(`${articles.length} news articles seeded.`);
  }

  if (!db.library_games || db.library_games.length === 0) {
    const library = buildLibraryRecords();
    library.forEach(game => insert('library_games', game));
    console.log(`${library.length} library games seeded.`);
  }

  if (db.ticker_items.length === 0) {
    const items = [
      'GTA VI LOCKED FOR NOV 19 — VICE CITY AWAITS',
      'FORTNITE × SOUTH PARK LIVE IN THE ITEM SHOP',
      'NEW XBOX CONTROLLERS REPORTEDLY IN TESTING',
      'ESPORTS WORLD CUP CLOSES IN PARIS — $75M PURSE',
      'BLACK FLAG REMAKE RUMORS RESURFACE',
      'THE DUSKBLOODS: SWITCH 2 EXCLUSIVE FROM FROMSOFTWARE',
    ];
    items.forEach((text, i) => insert('ticker_items', { text, is_active: true, sort_order: i }));
    console.log(`${items.length} ticker items seeded.`);
  }

  if (db.pro_tips.length === 0) {
    const tips = [
      { game_name: 'Valorant', title: 'Stop peeking head-on', description: 'Use off-angles and pre-fire common sightlines instead of walking straight into them.', sort_order: 0 },
      { game_name: 'Fortnite', title: 'Drill edits before you queue ranked', description: "Build fights are won in Creative, not in your ranked lobby.", sort_order: 1 },
      { game_name: 'League of Legends', title: 'Buy the ward before you need it', description: "Vision before objectives spawn, not after.", sort_order: 2 },
      { game_name: 'GTA Online', title: 'Run your sell missions in a private lobby', description: "Griefers can't touch a solo or invite-only session.", sort_order: 3 },
      { game_name: 'Marvel Rivals', title: "Coordinate ultimates, don't hoard them", description: "A team-up ultimate combo wins fights that solo ultimates can't.", sort_order: 4 },
    ];
    tips.forEach(t => insert('pro_tips', t));
    console.log(`${tips.length} pro tips seeded.`);
  }

  if (db.newsletters.length === 0) {
    const nl = insert('newsletters', {
      issue_number: 34,
      title: 'LEVEL UP WEEKLY',
      deck: 'Your weekly loadout: the drops worth knowing, the games worth starting, and the plays worth practicing.',
      read_time: '6 min',
    });

    const nlNews = [
      { title: 'GTA VI still locked in for November 19, Vice City awaits', description: "Rockstar's two-protagonist crime saga follows Jason Duval and Lucia Caminos through a reimagined Miami. After last year's delay, the window is holding.", category: 'Release', source: 'industry release tracking', is_feature: 1, sort_order: 0 },
      { title: 'Fortnite links up with South Park', description: 'Cartman, Kenny, Stan, Kyle, and Butters land in the Item Shop.', category: 'Crossover', source: 'Fortnite item shop rotation', is_feature: 0, sort_order: 1 },
      { title: 'New Xbox controllers reportedly incoming', description: 'A fresh report points to next-gen Xbox Wireless Controllers this year.', category: 'Hardware', source: 'Windows Central reporting', is_feature: 0, sort_order: 2 },
      { title: 'A new Wolfenstein may be brewing at MachineGames', description: 'Multiple reports suggest the developer is working on a next entry.', category: 'Rumor', source: 'multiple industry reports', is_feature: 0, sort_order: 3 },
      { title: 'Esports World Cup 2026 wraps in Paris', description: 'The third edition ran July 6 through August 23, spanning 25 events across 24 titles.', category: 'Esports', source: 'Esports World Cup', is_feature: 0, sort_order: 4 },
      { title: "Assassin's Creed Black Flag remake talk resurfaces", description: 'A leaked domain registration has fans speculating.', category: 'Rumor', source: 'domain registration leak', is_feature: 0, sort_order: 5 },
    ];
    nlNews.forEach(n => insert('newsletter_news', { newsletter_id: nl.id, ...n }));

    const nlGames = [
      { title: 'The Blood of Dawnwalker', description: "Built by former CD Projekt Red developers.", studio: 'Rebel Wolves', genre: 'Dark Fantasy RPG', art_colors: '#3a2233,#0d1512', sort_order: 0 },
      { title: "Marvel's Wolverine", description: "Following the template Spider-Man laid down.", studio: 'Insomniac Games', genre: 'Action-Adventure', art_colors: '#2a2410,#0d1512', sort_order: 1 },
      { title: 'The Duskbloods', description: "A Switch 2 exclusive from the Elden Ring studio.", studio: 'FromSoftware', genre: 'Action RPG · Switch 2', art_colors: '#122a2e,#0d1512', sort_order: 2 },
      { title: 'Control Resonant', description: "Details are thin so far, but Remedy returning to the Control universe is worth watching.", studio: 'Remedy Entertainment', genre: 'Third-Person Shooter', art_colors: '#1c1030,#0d1512', sort_order: 3 },
    ];
    nlGames.forEach(g => insert('newsletter_games', { newsletter_id: nl.id, ...g }));

    const nlTips = [
      { game_name: 'Valorant', title: 'Stop peeking head-on', description: 'Use off-angles and pre-fire common sightlines.', sort_order: 0 },
      { game_name: 'Fortnite', title: 'Drill edits before you queue ranked', description: "Build fights are won in Creative.", sort_order: 1 },
      { game_name: 'League of Legends', title: 'Buy the ward before you need it', description: "Vision before objectives spawn, not after.", sort_order: 2 },
      { game_name: 'GTA Online', title: 'Run your sell missions in a private lobby', description: "Griefers can't touch a solo session.", sort_order: 3 },
      { game_name: 'Marvel Rivals', title: "Coordinate ultimates, don't hoard them", description: "A team-up ultimate combo wins fights.", sort_order: 4 },
    ];
    nlTips.forEach(t => insert('newsletter_tips', { newsletter_id: nl.id, ...t }));

    const nlUpdates = [
      { title: 'FORTNITE', status: 'live', lines: '+ Added South Park crossover set\n+ New limited-time mode: Quints (5-player squads)', sort_order: 0 },
      { title: 'XBOX HARDWARE', status: 'rumored', lines: '~ Next-gen Xbox Wireless Controller reportedly in testing\n~ Xbox Elite Controller Series 3 revision possibly in the pipeline', sort_order: 1 },
      { title: 'GTA VI', status: 'live', lines: '~ Release window holding at November 19, 2026\n~ Vice City map and dual-protagonist structure confirmed', sort_order: 2 },
      { title: 'WOLFENSTEIN', status: 'rumored', lines: '~ New entry reportedly in development at MachineGames\n~ No official confirmation from Bethesda yet', sort_order: 3 },
    ];
    nlUpdates.forEach(u => insert('newsletter_updates', { newsletter_id: nl.id, ...u }));

    console.log('Newsletter #34 seeded with full content.');
  }

  console.log('Database seeded successfully!');
}

seed();
