// Hosts of this machine. URL allowlists that accept plain http (lead mock, POS mock, Telegram
// stand-in, local site origin, Deploy Hook test URL) use this list: a new loopback name goes
// here, not copied into each caller. Production traffic stays https on the real hosts.

export const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '[::1]'] as const;

export function isLoopbackHostname(hostname: string): boolean {
  return (LOOPBACK_HOSTS as readonly string[]).includes(hostname);
}
