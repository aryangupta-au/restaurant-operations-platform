"use strict";
const menu = require("../services/menuService");
const { paginate } = require("../utils/pagination");
module.exports = {
  categories: (store) => ({ status: 200, body: { data: menu.listCategories(store) } }),
  createCategory: (store, req, body) => ({ status: 201, body: menu.createCategory(store, req.user, body) }),
  list: (store, req) => ({ status: 200, body: paginate(menu.listItems(store, req.query), req.query) }),
  get: (store, req) => ({ status: 200, body: menu.getItem(store, req.params.id) }),
  create: (store, req, body) => ({ status: 201, body: menu.createItem(store, req.user, body) }),
  update: (store, req, body) => ({ status: 200, body: menu.updateItem(store, req.user, req.params.id, body) }),
};
