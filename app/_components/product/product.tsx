"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useI18n, money } from "@/app/_lib/i18n";
import type { ProductShape } from "@/app/_data/products";

export default function Product({ product }: { product: ProductShape }) {
  const { t } = useI18n();
  const [frame, setFrame] = useState(0);

  function scrub(event: React.MouseEvent<HTMLElement>) {
    if (product.gallery.length < 2) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(0.999, Math.max(0, (event.clientX - rect.left) / rect.width));
    setFrame(Math.floor(ratio * product.gallery.length));
  }

  return (
    <Link
      href={`/products/${product.slug}`}
      className="card max-w-125 min-w-50"
    >
      <figure
        className="aspect-square bg-ivory"
        onMouseMove={scrub}
        onMouseLeave={() => setFrame(0)}
      >
        <Image
          alt={t(`${product.prefix}.alt`)}
          src={product.gallery[frame] || product.gallery[0]}
          width={1024}
          height={1024}
          className="h-full w-full object-contain"
        />
      </figure>
      <div className="p-2 card-body">
        <h2 className="text-2xl card-title font-[Cormorant_Garamond_Variable] font-[350]">
          {t(`${product.prefix}.name`)}
        </h2>
        <p className="text-sm mt-2 font-light">{t(`${product.prefix}.meta`)}</p>
        <div className="flex justify-between mt-4 card-actions">
          <p className="text-sm">{money(product.price)}</p>
          <p className="underline text-end underline-offset-4 tracking-widest font-thin text-sm text-lime-900 uppercase">
            {t("product.view")}
          </p>
        </div>
      </div>
    </Link>
  );
}
