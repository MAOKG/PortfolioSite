const path = require('path');
const webpack = require('webpack');
const CopyWebpackPlugin = require('copy-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const extractPlugin = new MiniCssExtractPlugin({
  filename: 'main.[contenthash:12].css',
});

module.exports = {
  entry: './src/js/app.js',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'bundle.[contenthash:12].js',
    assetModuleFilename: 'assets/[name].[contenthash:12][ext]',
    clean: true,
  },
  devServer: {
    host: 'localhost',
    port: 8080,
    static: {
      directory: path.resolve(__dirname, 'dist'),
    },
  },
  module: {
    rules: [
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: 'babel-loader',
      },
      {
        test: /\.scss$/,
        use: [
          MiniCssExtractPlugin.loader,
          'css-loader',
          'postcss-loader',
          'resolve-url-loader',
          {
            loader: 'sass-loader',
            options: {
              sourceMap: true,
            },
          },
        ],
      },
      {
        test: /\.(jpe?g|png|svg|pdf|ico)$/i,
        type: 'asset/resource',
      },
    ],
  },
  plugins: [
    new webpack.ProvidePlugin({
      $: 'jquery',
      jQuery: 'jquery',
    }),
    extractPlugin,
    new HtmlWebpackPlugin({
      template: 'src/index.html',
      // Bypass html-minifier-terser while its high-severity advisories remain unpatched.
      minify: false,
      // Re-render in watch mode when only a copied asset changes.
      cache: false,
      templateParameters: (compilation) => ({
        asset(file) {
          const source = `src/assets/${file}`;
          const output = compilation
            .getAssets()
            .find(({ info }) => info.copied && info.sourceFilename === source && info.immutable);
          if (!output) throw new Error(`Missing hashed asset: ${source}`);
          return output.name;
        },
      }),
    }),
    new CopyWebpackPlugin({
      patterns: [
        {
          from: 'src/assets',
          to: 'assets/[path][name].[contenthash:12][ext]',
          globOptions: { ignore: ['**/robots.txt'] },
        },
        // Preserve direct résumé links and conventional browser/crawler paths.
        { from: 'src/assets/Resume.pdf', to: 'assets/Resume.pdf' },
        { from: 'src/assets/favicon.ico', to: 'favicon.ico' },
        { from: 'src/assets/robots.txt', to: 'robots.txt' },
      ],
    }),
  ],
};
