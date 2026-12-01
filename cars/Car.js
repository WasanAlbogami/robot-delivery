export default class Car extends Phaser.Physics.Arcade.Sprite {

    constructor(scene, x, y, texture, frame, direction = "right", speed = 80) {
        super(scene, x, y, texture, frame);

        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.direction = direction;
        this.speed = speed;

        this.setCollideWorldBounds(true);

        this.moveCar();
    }

    moveCar() {
        if (this.direction === "right") {
            this.setVelocity(this.speed, 0);
        } 
        else if (this.direction === "left") {
            this.setVelocity(-this.speed, 0);
        } 
        else if (this.direction === "up") {
            this.setVelocity(0, -this.speed);
        } 
        else if (this.direction === "down") {
            this.setVelocity(0, this.speed);
        }
    }

    update() {
        if (this.body.blocked.right) {
            this.direction = "left";
            this.moveCar();
        } 
        else if (this.body.blocked.left) {
            this.direction = "right";
            this.moveCar();
        } 
        else if (this.body.blocked.up) {
            this.direction = "down";
            this.moveCar();
        } 
        else if (this.body.blocked.down) {
            this.direction = "up";
            this.moveCar();
        }
    }
} 