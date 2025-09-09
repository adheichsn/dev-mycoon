import Display from "./Display";

export const metadata = { title: "Top 3 Display" };

export default function Page({ searchParams }) {
    const timeRange = (searchParams?.timeRange || "all").toLowerCase();
    return <Display initialTimeRange={timeRange} />;
}
