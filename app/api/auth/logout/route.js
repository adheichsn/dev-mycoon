export async function GET() {
    return new Response(JSON.stringify({ message: "Logout successful" }), {
        status: 200,
    });
}
