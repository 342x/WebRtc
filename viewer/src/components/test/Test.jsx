import React, { Component } from "react";

const Text = () => {
  return (
    <div className="wrapper">
      <div className="col">
        <h1>My ID: {this.state.myId}</h1>

        <label>Friend ID:</label>
        <input
          type="text"
          value={this.state.friendId}
          onChange={(e) => {
            this.setState({ friendId: e.target.value });
          }}
        />

        <br />
        <br />

        <label>Message:</label>
        <input
          type="text"
          value={this.state.message}
          onChange={(e) => {
            this.setState({ message: e.target.value });
          }}
        />

        <button onClick={this.send}>Send</button>
        <button onClick={this.videoCall}>Video Call</button>
        {this.state.messages.map((message, i) => {
          return (
            <div key={i}>
              <h3>{message.sender}:</h3>
              <p>{message.message}</p>
            </div>
          );
        })}
      </div>
      <div className="col">
        <div>
          <video ref={(ref) => (this.myVideo = ref)} />
        </div>
        <div>
          <video ref={(ref) => (this.friendVideo = ref)} />
        </div>
      </div>
    </div>
  );
};
