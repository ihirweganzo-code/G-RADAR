const bcrypt = require('bcryptjs');
const { getAll, insert, update } = require('./database');

function setupAdmin() {
  const readline = require('readline');
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  rl.question('Admin username: ', (username) => {
    rl.question('Admin password: ', (password) => {
      if (!username || !password) {
        console.error('Username and password are required.');
        rl.close();
        return;
      }

      const hash = bcrypt.hashSync(password, 10);
      const existing = getAll('admins').find(a => a.username === username);

      if (existing) {
        update('admins', existing.id, { password: hash });
        console.log(`Password updated for "${username}".`);
      } else {
        insert('admins', { username, password: hash });
        console.log(`Admin "${username}" created successfully.`);
      }

      rl.close();
    });
  });
}

setupAdmin();
