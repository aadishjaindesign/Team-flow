import { expect, it, vi } from "vitest";
import { api } from "@/api/client";
import { refresh, useConnection, useAppStore } from "@/stores/app-store";

it("starts empty and stops requesting sync after a connection failure", async () => {
  expect(useAppStore.getState().users).toEqual([]);
  const get = vi
    .spyOn(api, "get")
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue({ data: { setup: true } });
  refresh();
  await vi.waitFor(() => expect(useConnection.getState().phase).toBe("unavailable"));
  expect(get).toHaveBeenCalledTimes(1);
  refresh();
  await vi.waitFor(() => expect(useConnection.getState().phase).toBe("setup"));
  get.mockRestore();
});
