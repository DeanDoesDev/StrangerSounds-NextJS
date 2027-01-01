import "./style.css";
import "./welcome.css";
import "./pocket.css";
export const metadata = { title: "StrangerSounds • Four strangers. One song." };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
