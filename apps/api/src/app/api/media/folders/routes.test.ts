import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowedRoles: [] as string[][],
  createMediaFolder: vi.fn(),
  deleteMediaFolder: vi.fn(),
  getMediaFolderPath: vi.fn(),
  listMediaFolders: vi.fn(),
  moveMedia: vi.fn(),
  updateMediaFolder: vi.fn(),
}));

vi.mock("@/lib/auth/auth-server", () => ({
  withAuth: (roles: string[], handler: unknown) => {
    mocks.allowedRoles.push(roles);

    return (...args: unknown[]) =>
      (handler as (...handlerArgs: unknown[]) => unknown)(...args, {
        session: { user: { id: "editor", role: "EDITOR" } },
        roleName: "EDITOR",
      });
  },
}));
vi.mock("@/lib/services/media-folders.server", () => {
  class MediaFolderConflictError extends Error {}

  return {
    MediaFolderConflictError,
    createMediaFolder: mocks.createMediaFolder,
    deleteMediaFolder: mocks.deleteMediaFolder,
    getMediaFolderPath: mocks.getMediaFolderPath,
    listMediaFolders: mocks.listMediaFolders,
    moveMedia: mocks.moveMedia,
    updateMediaFolder: mocks.updateMediaFolder,
  };
});

import { DELETE, GET as getFolder, PATCH } from "./[id]/route";
import { POST as moveAssets } from "./move/route";
import { GET as listFolders, POST as createFolder } from "./route";

function request(url: string, method: string, body?: unknown) {
  return new Request(`http://localhost${url}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("media folder route contracts", () => {
  it("restricts folder mutations to editors and browsing to signed-in editorial roles", () => {
    expect(
      mocks.allowedRoles.filter((roles) => roles.join(",") === "ADMIN,EDITOR"),
    ).toHaveLength(3);
    expect(
      mocks.allowedRoles.filter(
        (roles) => roles.join(",") === "ADMIN,EDITOR,AUTHOR",
      ),
    ).toHaveLength(3);
  });

  it("rejects malformed queries and folder identifiers before querying", async () => {
    const queryResponse = await listFolders(
      request("/api/media/folders?limit=101", "GET"),
      { params: Promise.resolve({}) },
    );

    const idResponse = await getFolder(
      request("/api/media/folders/bad.id", "GET"),
      { params: Promise.resolve({ id: "bad.id" }) },
    );

    expect(queryResponse.status).toBe(400);
    expect(idResponse.status).toBe(400);
    expect(mocks.listMediaFolders).not.toHaveBeenCalled();
    expect(mocks.getMediaFolderPath).not.toHaveBeenCalled();
  });

  it("rejects invalid folder data and duplicate bulk asset ids", async () => {
    const folderResponse = await createFolder(
      request("/api/media/folders", "POST", { name: " " }),
      { params: Promise.resolve({}) },
    );

    const moveResponse = await moveAssets(
      request("/api/media/folders/move", "POST", {
        ids: [
          "11111111-1111-4111-8111-111111111111",
          "11111111-1111-4111-8111-111111111111",
        ],
        folderId: null,
      }),
      { params: Promise.resolve({}) },
    );

    expect(folderResponse.status).toBe(400);
    expect(moveResponse.status).toBe(400);
    expect(mocks.createMediaFolder).not.toHaveBeenCalled();
    expect(mocks.moveMedia).not.toHaveBeenCalled();
  });

  it("rejects malformed mutation identifiers before changing folders", async () => {
    const response = await PATCH(
      request("/api/media/folders/bad.id", "PATCH", { name: "Events" }),
      { params: Promise.resolve({ id: "bad.id" }) },
    );

    const deleteResponse = await DELETE(
      request("/api/media/folders/bad.id", "DELETE"),
      { params: Promise.resolve({ id: "bad.id" }) },
    );

    expect(response.status).toBe(400);
    expect(deleteResponse.status).toBe(400);
    expect(mocks.updateMediaFolder).not.toHaveBeenCalled();
    expect(mocks.deleteMediaFolder).not.toHaveBeenCalled();
  });
});
