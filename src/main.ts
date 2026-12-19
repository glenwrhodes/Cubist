import { mountScene } from "./view/scene";

const viewport = document.getElementById("viewport");
if (!viewport) throw new Error("Missing #viewport element");

mountScene(viewport);
