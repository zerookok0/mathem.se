import { onRequestGet as __api_cart_js_onRequestGet } from "F:\\DSH\\项目\\瑞典mathem\\functions\\api\\cart.js"
import { onRequestOptions as __api_cart_js_onRequestOptions } from "F:\\DSH\\项目\\瑞典mathem\\functions\\api\\cart.js"
import { onRequestGet as __api_checkout_js_onRequestGet } from "F:\\DSH\\项目\\瑞典mathem\\functions\\api\\checkout.js"
import { onRequestOptions as __api_checkout_js_onRequestOptions } from "F:\\DSH\\项目\\瑞典mathem\\functions\\api\\checkout.js"
import { onRequestPost as __api_checkout_js_onRequestPost } from "F:\\DSH\\项目\\瑞典mathem\\functions\\api\\checkout.js"
import { onRequestGet as __img_proxy___path___js_onRequestGet } from "F:\\DSH\\项目\\瑞典mathem\\functions\\img-proxy\\[[path]].js"

export const routes = [
    {
      routePath: "/api/cart",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_cart_js_onRequestGet],
    },
  {
      routePath: "/api/cart",
      mountPath: "/api",
      method: "OPTIONS",
      middlewares: [],
      modules: [__api_cart_js_onRequestOptions],
    },
  {
      routePath: "/api/checkout",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_checkout_js_onRequestGet],
    },
  {
      routePath: "/api/checkout",
      mountPath: "/api",
      method: "OPTIONS",
      middlewares: [],
      modules: [__api_checkout_js_onRequestOptions],
    },
  {
      routePath: "/api/checkout",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_checkout_js_onRequestPost],
    },
  {
      routePath: "/img-proxy/:path*",
      mountPath: "/img-proxy",
      method: "GET",
      middlewares: [],
      modules: [__img_proxy___path___js_onRequestGet],
    },
  ]