import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { createServer } from "http";
import { setupSocket } from "./server/socket.js";
import authRoutes from "./server/auth.js";
import adminRoutes from "./server/admin.js";
import roomsRoutes from "./server/rooms.js";
import { initDefaultAdmin, readData } from "./server/db.js";

async function startServer() {
  const app = express();
  const PORT = 3000;
  const httpServer = createServer(app);

  // Initialize DB files
  initDefaultAdmin();

  app.use(express.json());

  // API Routes
  app.get("/api/settings", (req, res) => {
    try {
      const settings = readData<any>("settings.json") || {};
      res.json({ 
        siteName: settings.siteName || "ZoomClon",
        siteTitle: settings.siteTitle || "ZoomClon Video Meetings",
        contactEmail: settings.contactEmail || "admin@example.com",
        contactTelegram: settings.contactTelegram || "https://t.me/telegram"
      });
    } catch (e) {
      console.error(e);
      res.json({
        siteName: "ZoomClon",
        siteTitle: "ZoomClon Video Meetings",
        contactEmail: "admin@example.com",
        contactTelegram: "https://t.me/telegram"
      });
    }
  });
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/rooms", roomsRoutes);

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Setup Socket.IO
  setupSocket(httpServer);

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
