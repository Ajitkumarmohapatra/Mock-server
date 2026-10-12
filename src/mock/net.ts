import { networkInterfaces } from 'node:os';

export const port = Number(process.env.PORT ?? 8080);

export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) found.push(net.address);
    }
  }
  return found;
}

export function lanUrl(): string {
  const ip = lanAddresses()[0];
  return ip ? `http://${ip}:${port}` : `http://localhost:${port}`;
}
