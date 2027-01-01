import { Monitor } from "./shared/Beta";
import "./style.css";
import "./welcome.css";
import "./pocket.css";
import "./phone.css";
export const metadata = { title: "StrangerSounds • Four strangers. One song." };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Monitor />
        {children}
      </body>
    </html>
  );
}
