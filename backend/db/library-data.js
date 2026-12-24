const LIBRARY_GAMES = [
  ['Elden Ring', 'Action RPG', 2022, 'PC, PS4, PS5, Xbox', 'Explore the Lands Between in FromSoftware’s open world.'],
  ['The Witcher 3: Wild Hunt', 'RPG', 2015, 'PC, PlayStation, Xbox, Switch', 'Geralt searches for Ciri across a war-torn land.'],
  ['Red Dead Redemption 2', 'Action adventure', 2018, 'PC, PS4, Xbox One', 'Outlaw Arthur Morgan in the fading American frontier.'],
  ['Grand Theft Auto V', 'Action adventure', 2013, 'PC, PlayStation, Xbox', 'Three criminals pull heists in Los Santos.'],
  ['Minecraft', 'Sandbox', 2011, 'PC, console, mobile', 'Build and survive in a world of blocks.'],
  ['Fortnite', 'Battle royale', 2017, 'PC, console, mobile', 'Drop in, loot, and be the last one standing.'],
  ['Zelda: Breath of the Wild', 'Adventure', 2017, 'Switch, Wii U', 'Roam a ruined Hyrule in any direction.'],
  ['Zelda: Tears of the Kingdom', 'Adventure', 2023, 'Switch', 'Build machines and explore the skies and depths of Hyrule.'],
  ['Super Mario Odyssey', 'Platformer', 2017, 'Switch', 'Mario travels the world with his hat companion, Cappy.'],
  ['God of War Ragnarök', 'Action adventure', 2022, 'PS4, PS5, PC', 'Kratos and Atreus face the end of the Norse realms.'],
  ['Marvel’s Spider-Man 2', 'Action adventure', 2023, 'PS5, PC', 'Peter Parker and Miles Morales defend New York.'],
  ['Cyberpunk 2077', 'RPG', 2020, 'PC, PlayStation, Xbox', 'A mercenary’s story in Night City.'],
  ['Baldur’s Gate 3', 'RPG', 2023, 'PC, Mac, PS5, Xbox', 'Turn-based party adventure built on Dungeons & Dragons.'],
  ['Hades', 'Roguelike', 2020, 'PC, console', 'Fight your way out of the Underworld.'],
  ['Hollow Knight', 'Metroidvania', 2017, 'PC, console', 'Explore a fallen insect kingdom.'],
  ['Hollow Knight: Silksong', 'Metroidvania', 2025, 'PC, console', 'Hornet climbs through a new kingdom.'],
  ['Clair Obscur: Expedition 33', 'RPG', 2025, 'PC, PS5, Xbox', 'A turn-based quest to stop the Paintress.'],
  ['Resident Evil 4 (remake)', 'Survival horror', 2023, 'PC, PlayStation, Xbox', 'Leon rescues the president’s daughter.'],
  ['Counter-Strike 2', 'Shooter', 2023, 'PC', 'Round-based five-on-five tactical matches.'],
  ['Valorant', 'Shooter', 2020, 'PC, PS5, Xbox', 'Tactical team shooter with agent abilities.'],
  ['Rocket League', 'Sports', 2015, 'PC, console', 'Football played with rocket-powered cars.'],
  ['Stardew Valley', 'Farming sim', 2016, 'PC, console, mobile', 'Restore a farm and get to know the town.'],
];

function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildLibraryRecords() {
  return LIBRARY_GAMES.map(([title, genre, year, platforms, description], index) => ({
    title,
    slug: slugify(title),
    genre,
    year,
    platforms,
    description,
    sort_order: index,
  }));
}

module.exports = { LIBRARY_GAMES, buildLibraryRecords, slugify };
