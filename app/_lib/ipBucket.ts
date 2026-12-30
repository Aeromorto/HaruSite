/**
 * Agrupa IPv6 pelo bloco /64: uma única conexão costuma receber um /64 inteiro
 * e, contando o endereço completo, bastaria trocar de IP para fugir do limite.
 * IPv4 (inclusive mapeado em IPv6) e valores não reconhecidos ficam como estão.
 */
export function ipBucket(ip: string): string {
  const address = ip.split("%")[0].toLowerCase();
  if (!address.includes(":")) return ip;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
  if (mapped) return mapped[1];

  let host: string;
  try {
    // O parser de URL valida e normaliza o IPv6 (zeros, "::", IPv4 no final).
    host = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  } catch {
    return ip;
  }
  const [head, tail] = host.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right];
  return `${groups.slice(0, 4).join(":")}::/64`;
}
