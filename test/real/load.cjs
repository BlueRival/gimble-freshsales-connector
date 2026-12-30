const { createCore } = require('@gimble/core');
const { Freshsales } = require('@gimble/freshsales');

if (new Freshsales().name !== 'freshsales') throw new Error('The connector has no name.');
if (typeof createCore !== 'function') throw new Error('The core has no createCore function.');
console.log('Loaded with require.');
