/** Sends every www.rolfll.com address to the same address on rolfll.com. */
export default {
  fetch(request: Request): Response {
    const url = new URL(request.url);
    url.protocol = 'https:';
    url.hostname = 'rolfll.com';
    return Response.redirect(url.toString(), 301);
  },
};
