import { createCore } from '@gimble/core';
import { Freshsales } from '@gimble/freshsales';

if (new Freshsales().name !== 'freshsales') throw new Error('The connector has no name.');
if (typeof createCore !== 'function') throw new Error('The core has no createCore function.');
console.log('Loaded with import.');
