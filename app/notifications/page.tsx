"use client";
import "../shared/show.css";
import { Nav } from "../shared/Pocket";
import { NotificationList } from "../shared/Notifications";
export default function NotificationsPage() {
  return (
    <main className="ssShow">
      <Nav page="/notifications" />
      <NotificationList />
    </main>
  );
}
