import type { ProductShape } from "@/app/_data/products";

export interface AccountAddress {
  name: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  uf: string;
  whatsapp: string;
}

export interface AccountProfile {
  email: string;
  name: string;
  whatsapp: string;
  address: AccountAddress;
}

export interface AccountCartLine {
  slug: string;
  id: ProductShape["id"];
  price: number;
  image: string;
  qty: number;
}
