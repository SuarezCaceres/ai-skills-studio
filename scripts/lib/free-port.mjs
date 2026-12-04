import { createServer } from 'node:net';

/**
 * Pide al sistema un puerto TCP libre en `127.0.0.1` (abre un servidor en el puerto 0 y lo cierra).
 * Evita los «Port ... is already in use» cuando varias suites o sesiones corren a la vez.
 * Se usa junto con `strictPort: true` en Vite.
 */
export function getFreePort(host = '127.0.0.1') {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.once('error', reject);
    server.listen(0, host, () => {
      const { port } = server.address();
      server.close((err) => (err ? reject(err) : resolvePort(port)));
    });
  });
}
