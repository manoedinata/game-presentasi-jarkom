// Entry Nitro untuk Vercel: preset bawaan Nitro v2 hanya mengekspor handler HTTP (tanpa upgrade WebSocket),
// sedangkan Vercel butuh default export http.Server untuk menerima koneksi WebSocket.
import '#nitro-internal-pollyfills';
import http from 'node:http';
import { useNitroApp } from 'nitropack/runtime';
import { toNodeListener } from 'h3';
import wsAdapter from 'crossws/adapters/node';

const nitroApp = useNitroApp();
const server = http.createServer(toNodeListener(nitroApp.h3App));
const { handleUpgrade } = wsAdapter(nitroApp.h3App.websocket);
server.on('upgrade', handleUpgrade);

export default server;
