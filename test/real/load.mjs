import { connect } from '@gimble/server';
import { freshsales as connector } from '@gimble/freshsales';

if (typeof connector.configure !== 'function') throw new Error('The connector has no configure function.');
if (typeof connect !== 'function') throw new Error('The core has no connect function.');
console.log('Loaded with import.');
