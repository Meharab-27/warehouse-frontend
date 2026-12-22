import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { api, baseURL } from "./apiClient";
import type { User } from "./domain";

export function useRealtime(user: User, warehouseIds: string) {
  const client = useQueryClient();
  const [socket, setSocket] = useState<Socket>();
  const [online, setOnline] = useState(false);
  useEffect(() => {
    const connection = io(new URL(baseURL, location.href).origin, {
      withCredentials: true,
      autoConnect: false,
    });
    setSocket(connection);
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ["data", user.id] });
    };
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lost = () => {
      setOnline(false);
      if (!timer)
        timer = setTimeout(function retry() {
          if (connection.connected) return;
          refresh();
          if (!connection.active)
            api<User>("/auth/me")
              .then(() => {
                if (!disposed) connection.connect();
              })
              .catch(() => setOnline(false));
          timer = setTimeout(retry, 30000);
        }, 30000);
    };
    let joined = false;
    connection.on("connect", () => {
      clearTimeout(timer);
      timer = undefined;
      setOnline(true);
      for (const id of warehouseIds.split(",").filter(Boolean))
        connection.emit("join", { room: "warehouse", id });
      if (joined) refresh();
      joined = true;
    });
    connection.on("disconnect", lost).on("connect_error", lost);
    for (const event of [
      "stock:updated",
      "shipment:status",
      "notification:new",
      "payment:updated",
    ])
      connection.on(event, refresh);
    connection.connect();
    return () => {
      clearTimeout(timer);
      disposed = true;
      connection.removeAllListeners();
      connection.disconnect();
    };
  }, [client, user.id, warehouseIds]);
  return { online, socket };
}
export function useOrderRooms(socket: Socket | undefined, orderIds: string) {
  useEffect(() => {
    if (!orderIds || !socket) return;
    const rooms = Array.from(new Set(orderIds.split(",").filter(Boolean))).map(
      (id) => ({ room: "order", id }),
    );
    const join = () => {
      for (const room of rooms) socket.emit("join", room);
    };
    if (socket.connected) join();
    socket.on("connect", join);
    return () => {
      socket.off("connect", join);
      if (socket.connected)
        for (const room of rooms) socket.emit("leave", room);
    };
  }, [orderIds, socket]);
}
