const express = require("express");
const app = express();
const env = require("dotenv").config();
const jwt = require("jsonwebtoken");
// const fs = require("fs");
// const bodyParser = require('body-parser');
// const assert = require("assert");
// const cors = require("cors");
// const LZ = require("lz-string");

// TODO: Build out controllers and services

const pass = process.env.PASS;
const port = process.env.PORT || 3000;
const frontend_url = process.env.FRONTEND_URL;

const MongoClient = require('mongodb').MongoClient;
// MONGODB_URI overrides the Atlas cluster, e.g. to run against a local database
const uri = process.env.MONGODB_URI || `mongodb+srv://zafir:${pass}@cluster0-twsfv.mongodb.net/test?retryWrites=true&w=majority`;
const client = new MongoClient(uri);

// ^ Connect to MongoDB
// The driver also connects on first use, so a failure here isn't fatal
client.connect().catch(err => {
  //console.log("Database connection err: ", err);
});

// ^ Secret Key for JWT
// Set JWT_SECRET to a long random value, e.g. the output of:
//   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
const secretKey = process.env.JWT_SECRET;
if (!secretKey) {
  console.error("JWT_SECRET is not set. Refusing to start without a secret for signing tokens.");
  process.exit(1);
}

// ^ Verify token middleware
function verifyToken(req, res, next) {
  // Get auth header value
  const bearerHeader = req.headers["authorization"];
  // Check if bearer is undefined 
  if (typeof bearerHeader !== "undefined") {
    // Split at the space
    const bearer = bearerHeader.split(" ");
    // Get token from array
    const bearerToken = bearer[1];
    // Set the token;
    req.token = bearerToken;
    // Call next middleware
    next();
  } else {
    // Forbidden
    res.sendStatus(403);
  }
}

app.use(express.json({limit: '50mb'}));
// app.use(cors());

// ^ Set headers on all responses for CORS access
app.use("/", (req, res, next)=> {
  res.set({
    "Access-Control-Allow-Origin": `${frontend_url}`,
    "Access-Control-Allow-Headers":"Content-Type,Access-Control-Allow-Headers, Authorization, X-Requested-With"
  });
  next();
})


// ^ POST Token route
// Requester can get a token if they send the is and display name of the user, if the user exists, a token is granted. Otherwise, no token
app.post("/token", (req, res, next)=> {
  if (!req.body.length === 2 || !req.body.id || !req.body.display_name) {
    return res.sendStatus(400);
  }
  let user = {
    id: req.body.id,
    dispay_name: req.body.display_name
  }
  // TODO: So if the user doesn't already exist in the db, we return forbidden? Doesn't make a lot of sense
  const collection = client.db("statify").collection("users");
  collection.findOne({ _id: req.body.id}).then((doc, err)=> {
    if (err) {
      return res.sendStatus(500);
    }
    if (doc) {
      jwt.sign({user}, secretKey, {expiresIn: "1d"}, (err, token)=> {
        return res.send(token);
      })
    } else {
      return res.sendStatus(403);
    }
  }).catch(()=> res.sendStatus(500))
})

// app.get("/testtoken", verifyToken, (req, res, next)=>{
//   jwt.verify(req.token, secretKey, (err, authData)=> {
//     if (err) {
//       return res.sendStatus(403);
//     } else {
//       res.send(authData)
//     }
//   })
// })

// ^ GET Current User Profile and Data
// Use JWT to protect route
app.get("/me", verifyToken, (req, res, next)=> {
  //console.log(`GET /me/${req.params.id}`);
  jwt.verify(req.token, secretKey, (err, authData)=> {
    if (err) {
      // Expired tokens and tokens signed with a previous secret get 401, so the frontend fetches a new one
      if (err.name === "TokenExpiredError" || err.message === "invalid signature") {
        return res.sendStatus(401);
      }
      else {
        return res.sendStatus(403);
      }
    }

    const collection = client.db("statify").collection("users");
    collection.findOne({_id: authData.user.id}).then((doc, err)=> {
      if (err) {
        //console.log(err);
        return res.sendStatus(500);
      }
      if (doc) {
        return res.send(doc);
      } else {
        return res.sendStatus(404);
      }

    }).catch(()=> res.sendStatus(500))

  })

});

// ^ GET a user's profile and data
app.get("/getuser/:id", (req, res, next)=> {
  //console.log(`GET /getuser/${req.params.id}`)

  const collection = client.db("statify").collection("users");
  collection.findOne({_id: req.params.id}).then((doc, err)=> {
    if (err) {
      //console.log(err);
      return res.sendStatus(500);
    }
    if (doc) {
      if (doc.share) {
        delete doc.profile["email"];
        return res.send(doc);
      } else {
        return res.sendStatus(401);
      }
    } else {
      return res.sendStatus(404);
    }

  }).catch(()=> res.sendStatus(500))
})

// ^ POST Store a user in the database
app.post("/storeuser", (req, res, next)=> {
  // console.log("POST /storeuser");
  let numparams = 3;


  if (Object.keys(req.body).length !== numparams || !req.body.profile || !req.body.id || !req.body.data) {
    return res.sendStatus(400);
  }

  const collection = client.db("statify").collection("users");
  collection.updateOne({_id: req.body.id}, {$set: {_id: req.body.id, profile: req.body.profile, data: req.body.data}}, {upsert: true}).then((resultdoc)=> {
    // A new user was inserted, so default their share setting to off
    if (resultdoc.upsertedCount === 1) {
      return collection.updateOne({_id: req.body.id}, {$set: {share: false}}, {upsert: true}).then(()=> {
        //console.log("A new user was succesfully inserted");
        return res.sendStatus(200);
      })
    }
    //console.log("A user was successfully updated");
    return res.sendStatus(200);
  }).catch((err)=> {
    //console.log("Database transaction err: ", err)
    return res.sendStatus(500);
  })
});

// ^ POST Set share permissions for a user
// Uses JWT to protect route
app.post("/setshare", verifyToken, (req, res, next)=> {
  // console.log("SET SHARE");
  jwt.verify(req.token, secretKey, (err, authData)=> {
    if (err) {
      // Expired tokens and tokens signed with a previous secret get 401, so the frontend fetches a new one
      if (err.name === "TokenExpiredError" || err.message === "invalid signature") {
        // console.log("SET SHARE TOKEN EXPIRED");
        return res.sendStatus(401);
      }
      else {
        return res.sendStatus(403);
      }
    }
    // console.log("SET SHARE TOKEN VALID")
    if (!req.body.id || !req.body.hasOwnProperty("share")) {
      return res.sendStatus(400);
    }

    const collection = client.db("statify").collection("users");
    collection.updateOne({ _id: req.body.id}, {$set: {share: req.body.share}}).then(()=> {
      return res.sendStatus(200);
    }).catch(()=> res.sendStatus(500))
  })
})

// ^ GET Share permissions for a user
// Uses JWT to protect route
app.get("/getshare", verifyToken, (req, res, next)=> {
  // console.log("GET SHARE");
  jwt.verify(req.token, secretKey, (err, authData)=> {
    if (err) {
      // Expired tokens and tokens signed with a previous secret get 401, so the frontend fetches a new one
      if (err.name === "TokenExpiredError" || err.message === "invalid signature") {
        // console.log("GET SHARE TOKEN EXPIRED");
        return res.sendStatus(401);
      }
      else {
        return res.sendStatus(403);
      }
    }
    // console.log("GETSHARE TOKEN VALID");
    const collection = client.db("statify").collection("users");
    collection.findOne({_id: authData.user.id}).then((doc, err)=> {
      if (err) {
        return res.sendStatus(500);
      } else {
        return res.send(doc.share);
      }
    }).catch(()=> res.sendStatus(500))
  })
})


var server = app.listen(port, function() {
  console.log(`Backend server is listening on port ${port}`);
})
