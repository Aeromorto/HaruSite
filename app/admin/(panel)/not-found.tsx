import Link from "next/link";

export default function AdminNotFound() {
  return (
    <>
      <h1>Não encontrado</h1>
      <p>
        <Link href="/admin/orders">Voltar aos pedidos</Link>
      </p>
    </>
  );
}
