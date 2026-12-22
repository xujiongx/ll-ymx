import { startServer } from "./server-core";

const { url } = await startServer();
console.log(`AmazonBox 已启动: ${url}`);