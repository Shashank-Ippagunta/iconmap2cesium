Cesium.Ion.defaultAccessToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6ImIwdWROWW1EN2FhWEs1em4iLCJqdGkiOiJiMzE5MjQ2MC02OTkxLTRlOTctOTU2OS0wYTE3ZDQ2Y2E1YTQiLCJpZCI6MTg1MzUyLCJzdWIiOiJTaGFzaGFuay1JcHBhZ3VudGEiLCJpc3MiOiJodHRwczovL2FwaS5jZXNpdW0uY29tIiwiYXVkIjoiQWNjZXNzIHRva2VuIiwiaWF0IjoxNzk2OTEzMjg3fQ.ZAwUUkGZJwM517vEkCipBwTr9F6mYxuleXA5JVakno8";
const viewer = new Cesium.Viewer("cesiumContainer", {
    animation: false,
    timeline: false,
    infoBox: false,
    selectionIndicator: false,
    baseLayerPicker: false,
    geocoder: false,
    baseLayer: Cesium.ImageryLayer.fromWorldImagery()
   // baseLayer: new Cesium.ImageryLayer(
   //     new Cesium.OpenStreetMapImageryProvider({ url: "https://tile.openstreetmap.org/" })
  //  )
});

try {
    const tilesetConfigs = [
        { name: "Saadiyat", assetId: 6246644, colourByCategory: true },
        { name: "Fountain", assetId: 6246535, colourByCategory: true },
        { name: "Diriyah", assetId: 6216139, colourByCategory: true, targetHeight: -18 },
        { name: "NISI", assetId: 6247704, colourByCategory: true }
    ];
     const standardClasses = [
        { name: "Walls", color: "red", keywords: ["wall"] },
        { name: "Floors and Slabs", color: "orange", keywords: ["floor", "flor", "slab"] },
        { name: "Columns", color: "cyan", keywords: ["column", "cols"] },
        { name: "Structural Framing", color: "blue", keywords: ["framing", "beam", "girder", "brace", "truss"] },
        { name: "Topography", color: "green", keywords: ["topo", "terrain"] },
        { name: "Stairs", color: "yellow", keywords: ["stair", "strs"] },
        { name: "Ramps", color: "magenta", keywords: ["ramp"] }
    ];
    const OTHER_CLASS_NAME = "Other";
    const OTHER_CLASS_COLOR = "lightgrey";
    const categoryOverrides = {
    };
    const COLOR_ALPHA = 1.0;
    const SHADE_FACES = true;
    const tilesets = await Promise.all(
        tilesetConfigs.map(config =>
            Cesium.Cesium3DTileset.fromIonAssetId(config.assetId)
        )
    );
    tilesets.forEach(ts => {
        viewer.scene.primitives.add(ts);
        ts.maximumScreenSpaceError = 32; // performance setting
    });
    function moveToHeight(tileset, targetHeight) {
        let origin = Cesium.Matrix4.getTranslation(
            tileset.root.computedTransform,
            new Cesium.Cartesian3()
        );
        if (Cesium.Cartesian3.magnitude(origin) < 1000.0) {
            origin = tileset.boundingSphere.center;
        }
        const carto = Cesium.Cartographic.fromCartesian(origin);
        const currentPosition = Cesium.Cartesian3.fromRadians(
            carto.longitude,
            carto.latitude,
            carto.height
        );
        const targetPosition = Cesium.Cartesian3.fromRadians(
            carto.longitude,
            carto.latitude,
            targetHeight
        );
        const translation = Cesium.Cartesian3.subtract(
            targetPosition,
            currentPosition,
            new Cesium.Cartesian3()
        );
        tileset.modelMatrix = Cesium.Matrix4.fromTranslation(translation);
    }
    tilesetConfigs.forEach((config, i) => {
        if (typeof config.targetHeight === "number") {
            moveToHeight(tilesets[i], config.targetHeight);
        }
    });
    // LOAD KML
      const resource = await Cesium.IonResource.fromAssetId(6195061);

    const dataSource = await Cesium.KmlDataSource.load(resource, {
        camera: viewer.scene.camera,
        canvas: viewer.scene.canvas
    });
    viewer.dataSources.add(dataSource);
    // NAVIGATION DROPDOWN
     const navItems = {};

    tilesetConfigs.forEach((config, i) => {
        navItems[config.name] = tilesets[i];
    });
    navItems["Oxagon"] = dataSource;
    const navSelect = document.createElement("select");
    navSelect.style.position = "absolute";
    navSelect.style.top = "10px";
    navSelect.style.left = "10px";
    navSelect.style.zIndex = "1000";
    navSelect.style.padding = "5px";
    navSelect.add(new Option("Navigate To...", ""));
    Object.keys(navItems).forEach(name => {
        navSelect.add(new Option(name, name));
    });
    viewer.container.appendChild(navSelect);
    navSelect.addEventListener("change", function () {
        const item = navItems[this.value];
        if (!item) return;
        viewer.flyTo(item, { duration: 2.0 });
    });
    // STANDARD CLASS TABLE
     function makeClass(name, css) {
        return {
            name: name,
            color: Cesium.Color.fromCssColorString(css).withAlpha(COLOR_ALPHA)
        };
    }
    const classList = standardClasses.map(c => {
        const entry = makeClass(c.name, c.color);
        entry.keywords = c.keywords.map(k => k.toLowerCase());
        return entry;
    });
    const otherClass = makeClass(OTHER_CLASS_NAME, OTHER_CLASS_COLOR);
    const classByName = {};
    classList.forEach(c => { classByName[c.name] = c; });
    classByName[otherClass.name] = otherClass;
    // "OST_Walls" -> "walls", "IFCClass_A__x002D__WALL" -> "ifcclassawall"
    function normaliseName(name) {
        return String(name)
            .toLowerCase()
            .replace(/^ost_/, "")
            .replace(/_x[0-9a-f]{4}_/g, "")
            .replace(/[^a-z0-9]/g, "");
    }
    // source category name -> standard class
    function matchClass(tilesetName, sourceName) {
        const overrides = categoryOverrides[tilesetName];
        if (overrides && overrides[sourceName] !== undefined) {
            return classByName[overrides[sourceName]] || otherClass;
        }
        const key = normaliseName(sourceName);
        for (let i = 0; i < classList.length; i++) {
            if (classList[i].keywords.some(k => key.includes(k))) {
                return classList[i];
            }
        }
        return otherClass;
    }
    const CLASS_PROPERTY_CANDIDATES = [
        "category", "categoryname", "revitcategory", "builtincategory",
        "ifcclass", "ifcclassname", "ifctype", "ifcentity",
        "class", "classname", "objecttype", "type", "layer"
    ];

    const MAX_DETECTION_TRIES = 500;
    let refreshTimer; // used by scheduleRefresh further down
    function readTilesetList(tileset, propertyId) {
        try {
            const md = tileset.metadata;
            if (!Cesium.defined(md) || !md.hasProperty(propertyId)) {
                return undefined;
            }
            return md.getProperty(propertyId);
        } catch (e) {
            return undefined;
        }
    }
    function buildIdLookup(tileset, idProperty, nameProperty) {

        const ids = readTilesetList(tileset, idProperty);
        const names = readTilesetList(tileset, nameProperty);

        if (!ids || !names || ids.length === 0) return undefined;

        const lookup = {};

        for (let i = 0; i < ids.length; i++) {
            lookup[String(ids[i])] = names[i];
        }

        return lookup;
    }
    const adapters = tilesetConfigs.map((config, i) => {
        const tileset = tilesets[i];
        const adapter = {
            name: config.name,
            tileset: tileset,
            enabled: config.colourByCategory !== false,
            structure: "C - no category information found yet",
            classProperty: config.classProperty, // undefined = detect
            detectionTries: 0,
            idLookups: {},        // property id -> { id: name }
            classCache: {},       // source name -> standard class
            sourceNames: {}       // source name -> standard class name
        };
        const categoryLookup = buildIdLookup(tileset, "categoryIds", "categoryNames");
        if (categoryLookup && !config.classProperty) {
            adapter.structure = "A - ids in tileset metadata";
            adapter.classProperty = "category";
            adapter.idLookups.category = categoryLookup;

            const subLookup = buildIdLookup(tileset, "subcategoryIds", "subcategoryNames");
            const modelLookup = buildIdLookup(tileset, "modelIds", "modelNames");

            if (subLookup) adapter.idLookups.subcategory = subLookup;
            if (modelLookup) adapter.idLookups.model = modelLookup;

            // All categories are known up front for this structure.
            Object.values(categoryLookup).forEach(sourceName => {
                classify(adapter, sourceName);
            });
        } else if (config.classProperty) {
            adapter.structure = "B - name on each object (set in EDIT 1)";
        }
        return adapter;
    });
    const adapterByTileset = new Map();
    adapters.forEach(a => adapterByTileset.set(a.tileset, a));
    // Find which property holds the category name (Structure B).
    function detectClassProperty(adapter, feature) {
        if (adapter.detectionTries >= MAX_DETECTION_TRIES) {
            adapter.classProperty = null; // give up: Structure C
            return;
        }
        adapter.detectionTries++;
        let ids;
        try {
            ids = feature.getPropertyIds();
        } catch (e) {
            return;
        }
        if (!ids || ids.length === 0) return;
        const byNormalised = {};
        ids.forEach(id => { byNormalised[normaliseName(id)] = id; });
        for (let i = 0; i < CLASS_PROPERTY_CANDIDATES.length; i++) {

            const id = byNormalised[CLASS_PROPERTY_CANDIDATES[i]];

            if (id === undefined) continue;

            const value = feature.getProperty(id);

            if (value === undefined || value === null || value === "") continue;

            adapter.classProperty = id;
            adapter.structure = "B - name on each object";
            scheduleRefresh();
            return;
        }
    }
    // Category name of one object, as written in its own tileset.
    function sourceNameOf(adapter, feature) {

        if (!feature || typeof feature.getProperty !== "function") {
            return undefined;
        }

        if (adapter.classProperty === undefined) {
            detectClassProperty(adapter, feature);
        }

        if (!adapter.classProperty) return undefined;

        let value;

        try {
            value = feature.getProperty(adapter.classProperty);
        } catch (e) {
            return undefined;
        }

        if (value === undefined || value === null || value === "") {
            return undefined;
        }

        const key = String(value);
        const lookup = adapter.idLookups[adapter.classProperty];

        return lookup ? (lookup[key] || key) : key;
    }

    // Source category name -> standard class (remembered per tileset).
    function classify(adapter, sourceName) {

        if (sourceName === undefined) return otherClass;

        let cls = adapter.classCache[sourceName];

        if (cls === undefined) {
            cls = matchClass(adapter.name, sourceName);
            adapter.classCache[sourceName] = cls;
            adapter.sourceNames[sourceName] = cls.name;
            scheduleRefresh(); // a new category appeared
        }
        return cls;
    }
    function classOf(adapter, feature) {
        return classify(adapter, sourceNameOf(adapter, feature));
    }
    // EXACT COLOURS ON THE MODEL
    function makeExactColourShader(tileset) {

        const upWC = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(
            tileset.boundingSphere.center,
            new Cesium.Cartesian3()
        );

        const eastWC = Cesium.Cartesian3.normalize(
            Cesium.Cartesian3.cross(
                Cesium.Cartesian3.UNIT_Z,
                upWC,
                new Cesium.Cartesian3()
            ),
            new Cesium.Cartesian3()
        );

        return new Cesium.CustomShader({

            lightingModel: Cesium.LightingModel.UNLIT,
            uniforms: {
                u_upWC: { type: Cesium.UniformType.VEC3, value: upWC },
                u_eastWC: { type: Cesium.UniformType.VEC3, value: eastWC },
                u_shadeFaces: { type: Cesium.UniformType.BOOL, value: SHADE_FACES }
            },
            fragmentShaderText: `
                void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material)
                {
                    float shade = 1.0;

                    if (u_shadeFaces)
                    {
                        // Direction each face points, worked out from the
                        // geometry itself, so it works with or without normals.
                        vec3 positionEC = fsInput.attributes.positionEC;
                        vec3 faceCross = cross(dFdx(positionEC), dFdy(positionEC));

                        if (length(faceCross) > 0.0)
                        {
                            vec3 n = normalize(faceCross);
                            vec3 upEC = normalize(czm_viewRotation * u_upWC);
                            vec3 eastEC = normalize(czm_viewRotation * u_eastWC);

                            float up = dot(n, upEC);
                            float east = dot(n, eastEC);
                            float north = max(0.0, 1.0 - up * up - east * east);

                            // Flat faces 100%, east/west walls about 90%,
                            // north/south walls about 80% of the legend colour.
                            shade = up * up + 0.79 * east * east + 0.61 * north;
                        }
                    }

                    material.diffuse = vec3(shade);
                }
            `
        });
    }

    adapters.forEach(adapter => {

        if (!adapter.enabled) return;

        adapter.tileset.colorBlendMode =
            Cesium.Cesium3DTileColorBlendMode.HIGHLIGHT;

        adapter.tileset.customShader =
            makeExactColourShader(adapter.tileset);
    });
    // STYLE (same rule on every tileset)
 
    let selectedClass = "ALL";
    let selectedFeature = null;

    function applyStyle(adapter) {

        if (!adapter.enabled) return;

        const style = new Cesium.Cesium3DTileStyle();

        style.show = {
            evaluate: function (feature) {
                if (selectedClass === "ALL") return true;
                return classOf(adapter, feature).name === selectedClass;
            }
        };

        style.color = {
    evaluateColor: function (feature, result) {

        if (feature === selectedFeature) {
            return Cesium.Color.clone(
                Cesium.Color.WHITE,
                result
            );
        }

        return Cesium.Color.clone(
            classOf(adapter, feature).color,
            result
            );
          }
        };

        // Clear first so Cesium re-evaluates every object.
        adapter.tileset.style = undefined;
        adapter.tileset.style = style;
    }
     // CATEGORY FILTER (standard classes, all tilesets)
     const categoryFilter = document.createElement("select");

    categoryFilter.style.position = "absolute";
    categoryFilter.style.top = "45px";
    categoryFilter.style.left = "10px";
    categoryFilter.style.zIndex = "1000";
    categoryFilter.style.padding = "5px";

    viewer.container.appendChild(categoryFilter);

    categoryFilter.addEventListener("change", function () {
        selectedClass = this.value;
        adapters.forEach(applyStyle);
        renderLegend();
    });
     // LEGEND PANEL (one legend for all tilesets)
    const legendPanel = document.createElement("div");

    legendPanel.style.position = "absolute";
    legendPanel.style.top = "50px";
    legendPanel.style.right = "10px";
    legendPanel.style.minWidth = "180px";
    legendPanel.style.maxWidth = "260px";
    legendPanel.style.maxHeight = "50%";
    legendPanel.style.overflowY = "auto";
    legendPanel.style.overflowX = "hidden";
    legendPanel.style.background = "rgba(0,0,0,0.8)";
    legendPanel.style.color = "white";
    legendPanel.style.padding = "10px";
    legendPanel.style.fontSize = "12px";
    legendPanel.style.borderRadius = "4px";
    legendPanel.style.zIndex = "1000";

    viewer.container.appendChild(legendPanel);

    function addLegendRow(color, label) {

        const row = document.createElement("div");
        row.style.display = "flex";
        row.style.alignItems = "center";
        row.style.marginTop = "4px";

        const swatch = document.createElement("span");
        swatch.style.flex = "0 0 14px";
        swatch.style.height = "14px";
        swatch.style.marginRight = "8px";
        swatch.style.border = "1px solid rgba(255,255,255,0.6)";
        swatch.style.background = color.withAlpha(1.0).toCssColorString();

        const text = document.createElement("span");
        text.style.overflowWrap = "anywhere"; // wrap long names
        text.textContent = label;

        row.appendChild(swatch);
        row.appendChild(text);
        legendPanel.appendChild(row);
    }

    // Standard classes found so far, in the order of EDIT 2,
    // with "Other" last. Value = number of source categories.
    function classesInUse() {

        const counts = {};

        adapters.forEach(adapter => {
            if (!adapter.enabled) return;
            Object.values(adapter.sourceNames).forEach(className => {
                counts[className] = (counts[className] || 0) + 1;
            });
        });

        const ordered = classList
            .filter(c => counts[c.name])
            .map(c => ({ cls: c, count: counts[c.name] }));

        if (counts[otherClass.name]) {
            ordered.push({ cls: otherClass, count: counts[otherClass.name] });
        }

        return ordered;
    }

    function renderLegend() {

        legendPanel.innerHTML = "";

        const title = document.createElement("div");
        title.style.fontWeight = "bold";
        title.style.marginBottom = "6px";
        title.textContent = "Category Legend";
        legendPanel.appendChild(title);

        classesInUse().forEach(entry => {

            if (selectedClass !== "ALL" && entry.cls.name !== selectedClass) {
                return;
            }

            const label = entry.cls === otherClass
                ? "Other categories (" + entry.count + ")"
                : entry.cls.name;

            addLegendRow(entry.cls.color, label);
        });
    }

    function renderFilterOptions() {

        while (categoryFilter.options.length > 0) {
            categoryFilter.remove(0);
        }

        categoryFilter.add(new Option("All Categories", "ALL"));

        classesInUse().forEach(entry => {
            categoryFilter.add(new Option(entry.cls.name, entry.cls.name));
        });

        categoryFilter.value = selectedClass;
    }

    // CONSOLE REPORT
     const lastReport = {};

    function reportMapping() {

        adapters.forEach(adapter => {

            const groups = {};

            Object.entries(adapter.sourceNames).forEach(([source, className]) => {
                (groups[className] = groups[className] || []).push(source);
            });

            const lines = Object.keys(groups).sort().map(className =>
                "    " + className + " <- " + groups[className].sort().join(", ")
            );

            const report =
                "[Colour mapping] " + adapter.name +
                "\n  structure: " + adapter.structure +
                "\n  property : " + (adapter.classProperty || "(none)") +
                (adapter.enabled ? "" : "\n  colourByCategory is false - original materials kept") +
                (lines.length ? "\n" + lines.join("\n") : "");

            if (lastReport[adapter.name] !== report) {
                lastReport[adapter.name] = report;
                console.log(report);
            }
        });
    }

    // New categories can appear while tiles are still loading,
    // so the legend, filter and report refresh shortly after.
    function scheduleRefresh() {

        if (refreshTimer !== undefined) return;

        refreshTimer = setTimeout(function () {
            refreshTimer = undefined;
            renderFilterOptions();
            renderLegend();
            reportMapping();
        }, 300);
    }

    adapters.forEach(applyStyle);
    renderFilterOptions();
    renderLegend();
    reportMapping();
    // PROPERTY PANEL
     const propertyPanel = document.createElement("div");

    propertyPanel.style.position = "absolute";
    propertyPanel.style.left = "10px";
    propertyPanel.style.bottom = "10px";
    propertyPanel.style.width = "350px";
    propertyPanel.style.maxHeight = "300px";
    propertyPanel.style.overflowY = "auto";
    propertyPanel.style.background = "rgba(0,0,0,0.8)";
    propertyPanel.style.color = "white";
    propertyPanel.style.padding = "10px";
    propertyPanel.style.fontSize = "12px";
    propertyPanel.style.zIndex = "9999";
    propertyPanel.textContent = "Select an object";

    viewer.container.appendChild(propertyPanel);

    function addPanelLine(label, value, bold) {

        const line = document.createElement("div");

        const name = document.createElement("b");
        name.textContent = label + ": ";

        const text = document.createElement("span");
        text.textContent = String(value);
        if (bold) text.style.fontWeight = "bold";

        line.appendChild(name);
        line.appendChild(text);
        propertyPanel.appendChild(line);
    }

    const MAX_PANEL_PROPERTIES = 40;
    // CLICK INSPECTOR (works on every tileset)
    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

    handler.setInputAction(function (movement) {

        const feature = viewer.scene.pick(movement.position);
        selectedFeature = Cesium.defined(feature) ? feature : null;
        adapters.forEach(applyStyle);
        propertyPanel.innerHTML = "";
        if (!Cesium.defined(feature)) {
            propertyPanel.textContent = "No object selected";
            return;
        }
        const adapter = adapterByTileset.get(feature.tileset);
        if (!adapter || typeof feature.getProperty !== "function") {
            propertyPanel.textContent = "No metadata";
            return;
        }
        const sourceName = sourceNameOf(adapter, feature);
        addPanelLine("Tileset", adapter.name);
        addPanelLine("Standard class", classify(adapter, sourceName).name, true);
        addPanelLine("Source category", sourceName === undefined ? "(none)" : sourceName);
        const spacer = document.createElement("div");
        spacer.style.height = "8px";
        propertyPanel.appendChild(spacer);
        let ids = [];
        try {
            ids = feature.getPropertyIds() || [];
        } catch (e) {
            ids = [];
        }

        ids.slice(0, MAX_PANEL_PROPERTIES).forEach(id => {

            let value = feature.getProperty(id);

            // Show the name instead of the id where a list exists.
            const lookup = adapter.idLookups[id];

            if (lookup && lookup[String(value)] !== undefined) {
                value = lookup[String(value)];
            }

            addPanelLine(id, value);
        });

        if (ids.length > MAX_PANEL_PROPERTIES) {
            addPanelLine("More", (ids.length - MAX_PANEL_PROPERTIES) + " properties not shown");
        }

    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
}
catch (error) {
 console.error(error);
}
