import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: {
    signIn: "/sign-in",
  },
  callbacks: {
    authorized: ({ req, token }) =>
      req.nextUrl.pathname === "/" ||
      /^\d{9}$/.test(req.nextUrl.pathname.slice(1)) ||
      Boolean(token),
  },
});

export const config = {
  matcher: [
    "/((?!api/auth|sign-in|sign-up|meeting/|_next/static|_next/image|favicon.ico|icons|images|manifest.json).*)",
  ],
};
