const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");

module.exports = {
  entry: "./src/index.js",
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "bundle.js",
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: "babel-loader",
          options: {
            presets: ["@babel/preset-env", "@babel/preset-react"],
          },
        },
      },
      {
        test: /\.less$/,
        use: ["style-loader", {
          loader: "css-loader",
          options: {
            modules: {
              localIdentName: "[local]__[hash:base64:5]",
            },
          }
        }, "less-loader"],
      },
      {
        test: /\.css$/,
        use: ["style-loader", "css-loader"],
      },
    ],
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: "./public/index.html",
    }),
  ],
  devServer: {
    port: 8361,
    host: "0.0.0.0",
    hot: true,
    open: true,
    allowedHosts: "all",
    historyApiFallback: true,
    // 添加代理配置
    proxy: {
      // API请求代理到远程服务器
      '/api': {
        target: 'http://10.2.112.180:3001',  // 远程服务器地址
        changeOrigin: true,
        secure: false,
        logLevel: 'debug'
      },
      // Socket.IO代理到远程服务器
      '/socket.io': {
        target: 'http://10.2.112.180:3001',
        changeOrigin: true,
        secure: false,
        ws: true,  // 启用WebSocket代理
        logLevel: 'debug'
      },
      // PeerJS代理到远程服务器
      '/peerjs': {
        target: 'http://10.2.112.180:9000',  // 确保这个地址可访问
        changeOrigin: true,
        secure: false,
        ws: true,  // 重要：启用WebSocket代理
        logLevel: 'debug',
        onError: (err, req, res) => {
          console.error('PeerJS代理错误:', err);
        }
      }
    }
  },
  resolve: {
    extensions: [".js", ".jsx"],
  },
};
