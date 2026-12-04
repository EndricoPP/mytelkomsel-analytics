declare module "google-play-scraper" {
  const gplay: {
    sort: { NEWEST: number };
    app(opsi: { appId: string; lang: string; country: string }): Promise<{ reviews: number }>;
    reviews(opsi: {
      appId: string;
      lang: string;
      country: string;
      sort: number;
      num: number;
      paginate: true;
      nextPaginationToken: string | null;
    }): Promise<{
      data: { id: string; date: string; score: number; text: string | null; version: string | null }[];
      nextPaginationToken: string | null;
    }>;
  };
  export default gplay;
}
