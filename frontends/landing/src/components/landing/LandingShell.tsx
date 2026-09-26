import LandingNavbar from "./LandingNavbar";
import Footer from "./Footer";
import ScrollToTopButton from "./ScrollToTopButton";
import { SmoothAnchorScroll } from "./SmoothAnchorScroll";

export default function LandingShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SmoothAnchorScroll />
      <LandingNavbar />
      <main>
        {children}
        <Footer />
      </main>
      <ScrollToTopButton />
    </>
  );
}
