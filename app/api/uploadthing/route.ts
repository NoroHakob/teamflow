import { createRouteHandler } from "uploadthing/next";

import { uploadRouter } from "./core";

// The token is read from UPLOADTHING_TOKEN.
export const { GET, POST } = createRouteHandler({ router: uploadRouter });
