import {defineConfig} from 'vite';
const target = process.env.BACKEND_URL || 'http://127.0.0.1:3000';
const proxy = {'/api/':target,'/health':target};
export default defineConfig({server:{proxy},preview:{proxy}});


