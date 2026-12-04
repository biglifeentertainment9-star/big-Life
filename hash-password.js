'use strict';
const readline = require('readline');
const bcrypt = require('bcryptjs');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
rl.question('Enter a NEW administrator password (minimum 14 characters): ', async password => {
  rl.close();
  if (password.length < 14) { console.error('Password must be at least 14 characters.'); process.exit(1); }
  console.log('\nADMIN_PASSWORD_HASH=' + await bcrypt.hash(password, 12));
});
