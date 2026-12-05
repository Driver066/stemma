// 三维向量的小工具：用来试 C++ 的函数列表和 Doxygen 用法卡片。
#pragma once

#include <cmath>

struct Vec3 {
    double x, y, z;
};

/**
 * @brief 点积 $\vec{a} \cdot \vec{b}$。
 * @param a 第一个向量。
 * @param b 第二个向量。
 * @return 两个向量的点积。
 */
inline double dot(const Vec3& a, const Vec3& b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * @brief 叉积 $\vec{a} \times \vec{b}$。
 * @param a 第一个向量。
 * @param b 第二个向量。
 * @return 和 a、b 都垂直的向量，方向按右手定则。
 */
inline Vec3 cross(const Vec3& a, const Vec3& b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}

/**
 * @brief 向量的长度 $\lVert \vec{v} \rVert$。
 * @param v 向量。
 * @return 长度，非负。
 */
inline double norm(const Vec3& v) {
    return std::sqrt(dot(v, v));
}

/**
 * @brief 单位向量。
 * @param v 向量，不能是零向量。
 * @return 和 v 同方向、长度为 1 的向量。
 * @throws 不抛异常；零向量会得到 NaN。
 */
inline Vec3 normalize(const Vec3& v) {
    const double n = norm(v);
    return {v.x / n, v.y / n, v.z / n};
}
