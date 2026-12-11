import React from "react";
import Header from "../_components/header/header";
import Footer from "../_components/footer/footer";
import BodyMark from "../_components/motion/bodyMark";

export default function NavigationLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BodyMark />
      <Header />
      {children}
      <Footer />
    </>
  );
}