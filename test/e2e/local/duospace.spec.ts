import { checkHomepageGrid } from '../duospace.helpers';
import { readFileSync } from 'node:fs';

checkHomepageGrid(readFileSync('public/index.html', 'utf8'));
