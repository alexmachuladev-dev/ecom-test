const fs = require('fs');
const path = require('path');
const MiniCssExtractPlugin = require("mini-css-extract-plugin");

const mode = process.env.NODE_ENV || 'development';
const devMode = mode === 'development';
const target = devMode ? 'web' : 'browserslist';
const devtool = devMode ? 'source-map' : undefined;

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

// Entries are merged by basename so a section's .scss and .js (e.g.
// section-featured-products.scss + section-featured-products.js) compile
// into a matching pair of assets (section-featured-products.css/.js) instead
// of one silently overwriting the other.
const entry = {};

Object.entries(sectionEntries).forEach(([name, filePath]) => {
    entry[name] = [filePath];
});

Object.entries(jsEntries).forEach(([name, filePath]) => {
    entry[name] = entry[name] ? [...entry[name], filePath] : [filePath];
});

module.exports = {
    mode,
    target,
    devtool,

    entry,

    output: {
        path: path.resolve(__dirname, 'assets'),
        filename: '[name].js',
        clean: false,
    },

    plugins: [
        new MiniCssExtractPlugin({
            filename: '[name].css',
        })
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