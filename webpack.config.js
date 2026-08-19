const fs = require('fs');
const path = require('path');
const MiniCssExtractPlugin = require("mini-css-extract-plugin");

const mode = process.env.NODE_ENV || 'development';
const devMode = mode === 'development';
const target = devMode ? 'web' : 'browserslist';
const devtool = devMode ? 'source-map' : undefined;

const assetsDir = path.resolve(__dirname, 'assets');
const sectionsDir = path.resolve(__dirname, 'src/scss/sections');
const jsDir = path.resolve(__dirname, 'src/js');

const sectionEntries = fs.existsSync(sectionsDir)
    ? fs.readdirSync(sectionsDir)
        .filter((file) => file.endsWith('.scss'))
        .reduce((entries, file) => {
            const name = path.basename(file, '.scss');
            entries[name] = path.resolve(sectionsDir, file);
            return entries;
        }, {})
    : {};

const jsEntries = fs.existsSync(jsDir)
    ? fs.readdirSync(jsDir)
        .filter((file) => file.endsWith('.js'))
        .reduce((entries, file) => {
            const name = path.basename(file, '.js');
            entries[name] = path.resolve(jsDir, file);
            return entries;
        }, {})
    : {};

const entry = {};

Object.entries(sectionEntries).forEach(([name, filePath]) => {
    entry[name] = [filePath];
});

Object.entries(jsEntries).forEach(([name, filePath]) => {
    entry[name] = entry[name] ? [...entry[name], filePath] : [filePath];
});

const BASE_SCSS_ENTRY_NAME = '_base-scss-build';
const baseScssSourcePath = path.resolve(__dirname, 'src/scss/_base.scss');
const baseCssOutputPath = path.resolve(assetsDir, 'base.css');
const hasBaseScss = fs.existsSync(baseScssSourcePath);

if (hasBaseScss) {
    entry[BASE_SCSS_ENTRY_NAME] = [baseScssSourcePath];
}

const BASE_SCSS_MARKER =
    '/* --- Auto-generated from src/scss/_base.scss by webpack. Edit that file, not this section. --- */';

class AppendBaseScssPlugin {
    apply(compiler) {
        compiler.hooks.afterEmit.tapPromise('AppendBaseScssPlugin', async () => {
            const generatedCssPath = path.resolve(assetsDir, `${BASE_SCSS_ENTRY_NAME}.css`);
            if (!fs.existsSync(generatedCssPath)) return;

            // The sourceMappingURL comment points at the .css.map deleted a
            // few lines down (there is nowhere for it to live once merged
            // into base.css) — stripped so it doesn't dangle.
            const generatedCss = fs.readFileSync(generatedCssPath, 'utf8')
                .replace(/\/\*# sourceMappingURL=.*?\*\/\s*$/, '')
                .trim();
            const existingBaseCss = fs.existsSync(baseCssOutputPath)
                ? fs.readFileSync(baseCssOutputPath, 'utf8')
                : '';

            const markerIndex = existingBaseCss.indexOf(BASE_SCSS_MARKER);
            const staticPart = (markerIndex === -1 ? existingBaseCss : existingBaseCss.slice(0, markerIndex)).replace(/\s*$/, '');

            const combined = `${staticPart}\n\n${BASE_SCSS_MARKER}\n${generatedCss}\n`;
            fs.writeFileSync(baseCssOutputPath, combined);

            ['css', 'css.map', 'js', 'js.map'].forEach((ext) => {
                const filePath = path.resolve(assetsDir, `${BASE_SCSS_ENTRY_NAME}.${ext}`);
                if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            });
        });
    }
}

module.exports = {
    mode,
    target,
    devtool,

    entry,

    output: {
        path: assetsDir,
        filename: '[name].js',
        clean: false,
    },

    plugins: [
        new MiniCssExtractPlugin({
            filename: '[name].css',
        }),
        ...(hasBaseScss ? [new AppendBaseScssPlugin()] : []),
    ],

    module: {
        rules: [
            {
                test:/\.(s|sc)ss$/i,
                exclude: '/node_modules/',
                use: [
                    MiniCssExtractPlugin.loader,
                    'css-loader',
                    'sass-loader'
                ]
            },
            {
                test:/\.js$/,
                loader: 'babel-loader',
                exclude: '/node_modules/'
            }
        ]
    }
};
