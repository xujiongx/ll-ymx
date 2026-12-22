export type AmazonSession = {
  getHtml(url: string): Promise<string>;
  postJson(
    url: string,
    body: string,
    headers?: Record<string, string>,
  ): Promise<{ isAddressUpdated?: number; successful?: number }>;
  dispose(): Promise<void>;
};